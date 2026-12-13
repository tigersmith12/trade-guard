// The core agent: audit a swap before it is signed.
// Every check returns a status, a plain-English reason and the evidence
// (endpoint or explorer link) that produced the number.
import { config, resolveMint, TRUSTED_AUTHORITY_MINTS, SYMBOL_BY_MINT } from './config.js';
import { getTokenPrices, getTokenInfo, getTopPools, coingeckoMode, hasOnchainAccess } from './coingecko.js';
import { getMint, getTop10Share } from './solana.js';
import { getQuote } from './jupiter.js';
import { fmtAmount } from './format.js';

const P = () => config.policy;
const ORDER = { pass: 0, info: 0, unavailable: 0, warn: 1, block: 2 };
// Sub-cent prices (long-tail tokens) would otherwise print as 1.820e-5.
const fmtUsd = (n) => {
  if (n == null) return 'n/a';
  if (n >= 1000) return `$${Math.round(n).toLocaleString('en-US')}`;
  const p = n.toPrecision(4);
  return `$${p.includes('e') ? n.toFixed(12).replace(/0+$/, '') : p}`;
};
const pct = (n) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;

function toUnits(raw, decimals) {
  // Exact for display purposes; avoids float issues on large raw amounts.
  const s = BigInt(raw).toString().padStart(decimals + 1, '0');
  return Number(`${s.slice(0, s.length - decimals)}.${s.slice(s.length - decimals) || '0'}`);
}
function toRaw(amount, decimals) {
  const [w, f = ''] = String(amount).split('.');
  return BigInt(w + f.padEnd(decimals, '0').slice(0, decimals));
}

/** Risk profile of a single token (used by check_token and inside check_swap). */
export async function assessToken(mintInput, { tradeUsd = null, isOutput = true } = {}) {
  const mint = resolveMint(mintInput);
  const checks = [];
  const add = (c) => checks.push(c);

  const onchain = await getMint(mint);
  const [info, pools, top10Rpc, prices] = await Promise.all([
    getTokenInfo(mint).catch(() => null),
    getTopPools(mint).catch(() => null),
    getTop10Share(mint, onchain.supplyRaw),
    getTokenPrices([mint]).catch(() => ({})),
  ]);
  const price = prices[mint];
  const priced = price?.usd ? price : null;
  const trusted = TRUSTED_AUTHORITY_MINTS.has(mint);
  const symbol = info?.symbol || SYMBOL_BY_MINT[mint] || null;
  const label = symbol || `${mint.slice(0, 4)}…${mint.slice(-4)}`;

  // Only the token you are receiving can trap you, so authority/extension
  // risks are warnings on the output side and info on the input side.
  const sev = (s) => (isOutput ? s : 'info');

  add(price?.error
    ? { id: 'price_coverage', status: sev('block'), title: 'CoinGecko unavailable', detail: `Could not fetch a price for ${label}: ${price.error}. Trade Guard fails closed when it cannot verify.`, evidence: price.endpoint }
    : price?.usd
    ? { id: 'price_coverage', status: 'pass', title: 'Priced by CoinGecko', detail: `${label} = ${fmtUsd(price.usd)} (${price.source}).`, evidence: price.endpoint }
    : { id: 'price_coverage', status: sev('block'), title: 'No CoinGecko price', detail: `CoinGecko has no USD price for ${label}, so the quote cannot be verified against the market.`, evidence: onchain.explorer });

  if (onchain.mintAuthority) {
    add({ id: 'mint_authority', status: trusted ? 'info' : sev('warn'), title: 'Mint authority is live',
      detail: trusted ? `Expected for a regulated stablecoin issuer (${onchain.mintAuthority.slice(0, 6)}…).` : `Someone (${onchain.mintAuthority.slice(0, 6)}…) can still mint more ${label} and dilute holders.`,
      evidence: onchain.explorer });
  } else add({ id: 'mint_authority', status: 'pass', title: 'Mint authority renounced', detail: 'Supply cannot be inflated.', evidence: onchain.explorer });

  if (onchain.freezeAuthority) {
    add({ id: 'freeze_authority', status: trusted ? 'info' : sev('warn'), title: 'Freeze authority is live',
      detail: trusted ? 'Expected for a regulated stablecoin issuer.' : `The issuer can freeze ${label} in your wallet, a common honeypot pattern.`,
      evidence: onchain.explorer });
  } else add({ id: 'freeze_authority', status: 'pass', title: 'No freeze authority', detail: 'Your tokens cannot be frozen.', evidence: onchain.explorer });

  if (onchain.program === 'token-2022') {
    const e = onchain.extensions;
    if (e.permanentDelegate) add({ id: 'permanent_delegate', status: sev('block'), title: 'Permanent delegate', detail: 'A third party can move or burn tokens from any wallet.', evidence: onchain.explorer });
    const fee = e.transferFeeConfig?.newerTransferFee?.transferFeeBasisPoints ?? e.transferFeeConfig?.olderTransferFee?.transferFeeBasisPoints;
    if (fee > 0) add({ id: 'transfer_fee', status: sev(fee >= 500 ? 'block' : 'warn'), title: `Transfer fee ${(fee / 100).toFixed(2)}%`, detail: 'Every transfer of this token is taxed.', evidence: onchain.explorer });
    if (e.transferHook?.programId) add({ id: 'transfer_hook', status: sev('warn'), title: 'Transfer hook', detail: `Transfers run custom program ${e.transferHook.programId.slice(0, 6)}…, which could block selling.`, evidence: onchain.explorer });
  }

  if (info) {
    if (info.isHoneypot === 'yes' || info.isHoneypot === true) add({ id: 'honeypot', status: sev('block'), title: 'Flagged as honeypot', detail: 'CoinGecko token security data flags this token as a honeypot.', evidence: info.endpoint });
    if (info.gtScore != null) add({ id: 'gt_score', status: info.gtScore < P().minGtScore ? sev('warn') : 'pass', title: `GT Score ${info.gtScore.toFixed(0)}/100`, detail: info.gtScore < P().minGtScore ? `Below your policy minimum of ${P().minGtScore}.` : 'CoinGecko/GeckoTerminal trust score is healthy.', evidence: info.endpoint });
  }

  const top10 = info?.top10Pct ?? top10Rpc;
  if (top10 == null) add({ id: 'holder_concentration', status: 'unavailable', title: 'Holder concentration not checked', detail: 'Neither CoinGecko holder data nor the Solana RPC returned a distribution for this token.', evidence: onchain.explorer });
  else add({ id: 'holder_concentration', status: top10 > P().warnTop10HolderPct && !trusted ? sev('warn') : 'pass', title: `Top 10 holders: ${top10.toFixed(1)}%`, detail: top10 > P().warnTop10HolderPct ? 'Highly concentrated supply; a few wallets can dump on you (pool and exchange wallets are included).' : 'Supply is reasonably distributed.', evidence: info?.top10Pct != null ? info.endpoint : onchain.explorer });

  if (pools?.pools?.length) {
    const deepest = pools.pools[0];
    const total = pools.pools.reduce((s, p) => s + p.reserveUsd, 0);
    if (total < P().minLiquidityUsd) add({ id: 'liquidity', status: sev('block'), title: `Thin liquidity: ${fmtUsd(total)}`, detail: `Below your ${fmtUsd(P().minLiquidityUsd)} minimum across its top pools.`, evidence: pools.endpoint });
    else if (tradeUsd != null) {
      const share = (tradeUsd / deepest.reserveUsd) * 100;
      const st = share >= P().blockPoolSharePct ? 'block' : share >= P().warnPoolSharePct ? 'warn' : 'pass';
      add({ id: 'pool_share', status: st, title: `Trade is ${share.toFixed(2)}% of deepest pool`, detail: `${deepest.name} on ${deepest.dex} holds ${fmtUsd(deepest.reserveUsd)}.`, evidence: pools.endpoint });
    } else add({ id: 'liquidity', status: 'pass', title: `Liquidity ${fmtUsd(total)}`, detail: `Deepest pool: ${deepest.name} (${fmtUsd(deepest.reserveUsd)}).`, evidence: pools.endpoint });
  } else if (!hasOnchainAccess()) {
    add({ id: 'liquidity', status: 'unavailable', title: 'Liquidity not checked', detail: 'Needs a CoinGecko API key (onchain pools endpoint).', evidence: null });
  } else if (pools) {
    // The endpoint answered but knows of no pool for this token: there is no
    // exit liquidity we can verify, so fail closed rather than pass silently.
    add({ id: 'liquidity', status: sev('block'), title: 'No pool data for this token', detail: 'CoinGecko lists no pools for this mint, so exit liquidity cannot be verified.', evidence: pools.endpoint });
  } else {
    add({ id: 'liquidity', status: 'unavailable', title: 'Liquidity not checked', detail: 'The CoinGecko pools endpoint did not respond.', evidence: null });
  }

  return { mint, symbol, name: info?.name || null, decimals: onchain.decimals, program: onchain.program, price: priced, checks };
}

/**
 * Audit a swap. amount is in human units of the input token.
 * Returns { verdict: ALLOW|WARN|BLOCK, summary, checks[], quote, ... }
 */
export async function checkSwap({ from, to, amount, slippageBps }) {
  const started = Date.now();
  const inputMint = resolveMint(from);
  const outputMint = resolveMint(to);
  if (inputMint === outputMint) throw new Error('Input and output token are the same');
  if (!(Number(amount) > 0)) throw new Error('Amount must be a positive number');
  slippageBps = Number(slippageBps ?? P().defaultSlippageBps);

  const inMint = await getMint(inputMint);
  const amountRaw = toRaw(amount, inMint.decimals);
  const [{ quote, url: quoteUrl }, prices] = await Promise.all([
    getQuote({ inputMint, outputMint, amountRaw, slippageBps }),
    getTokenPrices([inputMint, outputMint]),
  ]);
  const pIn = prices[inputMint]?.usd ? prices[inputMint] : null;
  const inUsd = pIn ? Number(amount) * pIn.usd : null;

  const [inTok, outTok] = await Promise.all([
    assessToken(inputMint, { isOutput: false, tradeUsd: inUsd }),
    assessToken(outputMint, { isOutput: true, tradeUsd: inUsd }),
  ]);
  const pOut = prices[outputMint]?.usd ? prices[outputMint] : null;
  const outUnits = toUnits(quote.outAmount, outTok.decimals);
  const minUnits = toUnits(quote.otherAmountThreshold, outTok.decimals);
  const outUsd = pOut ? outUnits * pOut.usd : null;

  const checks = [];
  if (inUsd != null && outUsd != null) {
    const dev = (outUsd / inUsd - 1) * 100;
    const st = dev <= -P().blockDeviationPct ? 'block' : dev <= -P().warnDeviationPct ? 'warn' : dev >= P().blockDeviationPct ? 'warn' : 'pass';
    checks.push({ id: 'price_deviation', status: st, title: `Quote vs market: ${pct(dev)}`,
      detail: `You pay ${fmtUsd(inUsd)} and receive ${fmtUsd(outUsd)} at CoinGecko prices.` + (st === 'warn' && dev > 0 ? ' A quote far above market usually means a stale or manipulated price.' : ''),
      evidence: pOut.endpoint, value: dev });
    const fair = inUsd / pOut.usd;
    checks.push({ id: 'fair_value', status: 'info', title: `Fair output ≈ ${fmtAmount(fair)} ${outTok.symbol || ''}`.trim(), detail: `Quoted ${fmtAmount(outUnits)}; worst case after ${slippageBps / 100}% slippage ${fmtAmount(minUnits)}.`, evidence: pIn.endpoint });
  } else {
    checks.push({ id: 'price_deviation', status: 'block', title: 'Cannot compare to market', detail: [prices[inputMint]?.error, prices[outputMint]?.error].filter(Boolean)[0] || 'One side of the trade has no CoinGecko price.', evidence: quoteUrl });
  }

  const impact = Number(quote.priceImpactPct || 0) * 100;
  checks.push({ id: 'price_impact', status: impact >= P().blockImpactPct ? 'block' : impact >= P().warnImpactPct ? 'warn' : 'pass', title: `Router price impact ${impact.toFixed(3)}%`, detail: `Route: ${quote.routePlan.map(r => r.swapInfo.label).join(' → ')}.`, evidence: quoteUrl, value: impact });

  if (slippageBps > 300) checks.push({ id: 'slippage', status: 'warn', title: `Slippage tolerance ${slippageBps / 100}%`, detail: 'Wide slippage invites sandwich attacks.', evidence: quoteUrl });

  // An unavailable check is about the pair, not each leg, so report it once.
  const seenUnavailable = new Set();
  const tagged = [
    ...checks,
    ...outTok.checks.map(c => ({ ...c, token: outTok.symbol || 'output' })),
    ...inTok.checks.filter(c => c.status !== 'pass' && c.id !== 'pool_share').map(c => ({ ...c, token: inTok.symbol || 'input' })),
  ].filter(c => {
    if (c.status !== 'unavailable') return true;
    if (seenUnavailable.has(c.id)) return false;
    seenUnavailable.add(c.id);
    return true;
  });
  // Pool share is computed against the output token's pool for the trade size.
  const worst = tagged.reduce((w, c) => Math.max(w, ORDER[c.status] ?? 0), 0);
  const verdict = ['ALLOW', 'WARN', 'BLOCK'][worst];
  const reasons = tagged.filter(c => c.status === (verdict === 'BLOCK' ? 'block' : 'warn')).map(c => c.title);

  // Checks that could not run at all. The verdict stands on what did run, but
  // ALLOW must never read as fully verified when part of the audit was skipped.
  const unverified = [...tagged.filter(c => c.status === 'unavailable')
    .reduce((m, c) => m.set(c.id, c.title), new Map()).entries()]
    .map(([id, title]) => ({ id, title }));

  const base = verdict === 'ALLOW' ? 'Quote matches the market and no token risks were found.' : `${verdict === 'BLOCK' ? 'Blocked' : 'Caution'}: ${reasons.join('; ')}.`;
  const summary = unverified.length
    ? `${base} Not verified: ${unverified.map(u => u.title.toLowerCase()).join('; ')} (a CoinGecko API key enables these checks).`
    : base;

  return {
    verdict,
    summary,
    trade: {
      from: { mint: inputMint, symbol: inTok.symbol, amount: Number(amount), usd: inUsd },
      to: { mint: outputMint, symbol: outTok.symbol, quoted: outUnits, minimum: minUnits, usd: outUsd },
      slippageBps,
    },
    checks: tagged,
    quote,
    meta: { coingeckoMode: coingeckoMode(), unverified, policy: P(), ms: Date.now() - started, checkedAt: new Date().toISOString(), dataAttribution: 'Price and onchain data by CoinGecko (https://www.coingecko.com/en/api)' },
  };
}

export { toRaw, toUnits };
