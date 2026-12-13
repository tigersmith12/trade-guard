#!/usr/bin/env node
// Generates the demo output used on the Agensi listing page and in the screenshots.
//
// Runs the REAL audit code (src/guard.js) against a pinned fixture of market data,
// so the output, wording and thresholds are exactly what a buyer will see. Only the
// network is faked. Nothing here ships in the skill zip.
//
//   node agensi/tools/sample-run.mjs
//
// Writes agensi/demo/*.txt (plain) for pasting into the listing form.
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../demo/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const SOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

// Pinned market snapshot. Prices in USD, pools = deepest pool reserve in USD.
const world = {
  prices: { [SOL]: 142.5, [USDC]: 1, [BONK]: 0.0000182 },
  decimals: { [SOL]: 9, [USDC]: 6, [BONK]: 5 },
  info: {
    [SOL]: { symbol: 'SOL', name: 'Solana', gt: 96, top10: 18, mintAuth: null, freezeAuth: null },
    [USDC]: { symbol: 'USDC', name: 'USD Coin', gt: 98, top10: 42, mintAuth: 'BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZyt4vwenNw5ruG', freezeAuth: '7dGbd2QZcCKcTndnHcTL8q7SMVXAkp688NTQYwrRCrar' },
    // Long-tail token with a live freeze authority, thin liquidity and concentrated supply.
    [BONK]: { symbol: 'BONK', name: 'Bonk', gt: 22, top10: 61, mintAuth: null, freezeAuth: 'Frz1111111111111111111111111111111111111111' },
  },
  pools: { [SOL]: 84_000_000, [USDC]: 500_000_000, [BONK]: 58_000 },
  impact: { [SOL]: '0.00012', [USDC]: '0.00008', [BONK]: '0.0031' },
  dev: 0,          // quote deviation vs market, e.g. -0.014 for -1.4%
};

const json = (o) => new Response(JSON.stringify(o), { status: 200 });
const poolName = (m) => (m === BONK ? 'SOL / BONK' : m === USDC ? 'SOL / USDC' : 'USDC / SOL');
const dexFor = (m) => (m === BONK ? 'raydium' : 'orca');

globalThis.fetch = async (url, opts = {}) => {
  url = String(url);

  if (url.includes('/quote?')) {
    const u = new URL(url);
    const inputMint = u.searchParams.get('inputMint');
    const outputMint = u.searchParams.get('outputMint');
    const inAmount = BigInt(u.searchParams.get('amount'));
    const inUnits = Number(inAmount) / 10 ** world.decimals[inputMint];
    const inUsd = inUnits * world.prices[inputMint];
    const outUsd = inUsd * (1 + world.dev);
    const outAmount = BigInt(Math.round((outUsd / world.prices[outputMint]) * 10 ** world.decimals[outputMint]));
    return json({
      inputMint, outputMint, inAmount: String(inAmount), outAmount: String(outAmount),
      otherAmountThreshold: String((outAmount * 995n) / 1000n),
      priceImpactPct: world.impact[outputMint],
      routePlan: [{ swapInfo: { label: dexFor(outputMint) === 'raydium' ? 'Raydium' : 'Orca' } }],
    });
  }

  if (url.includes('/simple/token_price/solana')) {
    const m = new URL(url).searchParams.get('contract_addresses');
    return json({ [m]: { usd: world.prices[m] } });
  }

  if (url.includes('/onchain/simple/networks/solana/token_price/')) {
    const addrs = url.split('token_price/')[1].split('?')[0].split(',');
    return json({ data: { attributes: { token_prices: Object.fromEntries(addrs.map((a) => [a, String(world.prices[a])])) } } });
  }

  if (!KEYED && (url.includes('/info') || url.includes('/pools?'))) {
    throw new Error(`no onchain endpoints without a key: ${url}`);
  }

  if (url.includes('/tokens/') && url.includes('/info')) {
    const m = url.split('/tokens/')[1].split('/')[0];
    const t = world.info[m];
    return json({ data: { attributes: {
      symbol: t.symbol, name: t.name, gt_score: t.gt,
      holders: { count: 412_000, distribution_percentage: { top_10: String(t.top10) } },
    } } });
  }

  if (url.includes('/pools?')) {
    const m = url.split('/tokens/')[1].split('/')[0];
    return json({ data: [{ attributes: { address: 'pooL1111', name: poolName(m), reserve_in_usd: String(world.pools[m]), volume_usd: { h24: '4820000' } }, relationships: { dex: { data: { id: dexFor(m) } } } }] });
  }

  if (opts.method === 'POST') {
    const body = JSON.parse(opts.body);
    if (body.method === 'getAccountInfo') {
      const m = body.params[0];
      const t = world.info[m];
      return json({ result: { value: { owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', data: { parsed: { type: 'mint', info: {
        decimals: world.decimals[m], mintAuthority: t.mintAuth, freezeAuthority: t.freezeAuth,
        supply: String(10n ** BigInt(world.decimals[m]) * 1000000n),
      } } } } } });
    }
    if (body.method === 'getTokenLargestAccounts') {
      if (!KEYED) return json({ result: { value: [] } });
      return json({ result: { value: [] } });
    }
  }

  throw new Error(`Unmocked fetch: ${url}`);
};

const KEYED = process.env.SAMPLE_KEYLESS !== '1';
process.env.COINGECKO_API_KEY = KEYED ? 'fixture-key' : '';
process.env.COINGECKO_PLAN = KEYED ? 'pro' : '';
process.env.NO_COLOR = '1';

const { checkSwap } = await import('../../src/guard.js');
const { renderReport } = await import('../../src/format.js');

const scenarios = KEYED ? [
  { file: 'allow.txt', cmd: 'trade-guard check SOL USDC 1', args: { from: 'SOL', to: 'USDC', amount: 1 }, dev: -0.0014, note: 'Fair quote on a blue-chip pair: ALLOW.' },
  { file: 'warn.txt', cmd: 'trade-guard check SOL BONK 0.5', args: { from: 'SOL', to: 'BONK', amount: 0.5 }, dev: -0.006, note: 'Long-tail token with a live freeze authority: WARN.' },
  { file: 'block.txt', cmd: 'trade-guard check SOL BONK 50', args: { from: 'SOL', to: 'BONK', amount: 50 }, dev: -0.004, note: 'Trade too large for the pool: BLOCK.' },
] : [
  { file: 'keyless.txt', cmd: 'trade-guard check SOL BONK 0.5   # no API key', args: { from: 'SOL', to: 'BONK', amount: 0.5 }, dev: -0.006, note: 'Free tier: what runs, and what it says it could not check.' },
];

for (const s of scenarios) {
  world.dev = s.dev;
  const r = await checkSwap(s.args);
  // renderReport needs the rendered fields only; quote is dropped like the CLI does.
  delete r.quote;
  const text = renderReport(r);
  writeFileSync(new URL(s.file, OUT), `$ ${s.cmd}\n\n${text}\n`);
  // The MCP tool returns JSON. Persist the real object so the listing screenshot
  // shows the same numbers as the terminal report, not a retyped approximation.
  if (s.file === 'block.txt') writeFileSync(new URL('block.json', OUT), JSON.stringify(r, null, 2) + '\n');
  console.error(`${s.file}: verdict=${r.verdict} (${r.checks.length} checks)  ${s.note}`);
}
