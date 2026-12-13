// Offline tests: fetch is replaced with fixtures so verdict logic is
// deterministic. Run with `npm test`.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.COINGECKO_API_KEY = 'test-key';
process.env.COINGECKO_PLAN = 'pro';

const SOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const RUG = 'RuGxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'.slice(0, 44);

let world;
function baseWorld() {
  return {
    prices: { [SOL]: 100, [USDC]: 1, [RUG]: 0.01 },
    mints: {
      [SOL]: { decimals: 9, mintAuthority: null, freezeAuthority: null, supply: '1000000000000000000' },
      [USDC]: { decimals: 6, mintAuthority: 'BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZyt4vwenNw5ruG', freezeAuthority: '7dGbd2QZcCKcTndnHcTL8q7SMVXAkp688NTQYwrRCrar', supply: '8500780641813282' },
      [RUG]: { decimals: 6, mintAuthority: 'Dev1111111111111111111111111111111111111111', freezeAuthority: 'Dev1111111111111111111111111111111111111111', supply: '1000000000000000' },
    },
    info: { [SOL]: { gt: 95, top10: 10 }, [USDC]: { gt: 99, top10: 40 }, [RUG]: { gt: 12, top10: 92 } },
    pools: { [SOL]: 50_000_000, [USDC]: 80_000_000, [RUG]: 40_000 },
    outAmount: null,  // set per test
    impact: '0.0005',
    emptyMarket: false, // CoinGecko answers, but with no info and no pools
  };
}

const json = (o) => new Response(JSON.stringify(o), { status: 200 });
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  if (url.includes('/quote?')) {
    const u = new URL(url);
    return json({ inputMint: u.searchParams.get('inputMint'), outputMint: u.searchParams.get('outputMint'), inAmount: u.searchParams.get('amount'), outAmount: world.outAmount, otherAmountThreshold: world.outAmount, priceImpactPct: world.impact, routePlan: [{ swapInfo: { label: 'TestDEX' } }] });
  }
  if (url.includes('/onchain/simple/networks/solana/token_price/')) {
    const addrs = url.split('token_price/')[1].split('?')[0].split(',');
    return json({ data: { attributes: { token_prices: Object.fromEntries(addrs.map(a => [a, String(world.prices[a])])) } } });
  }
  if (world.emptyMarket && (url.includes('/info') || url.includes('/pools?'))) {
    return json({ data: url.includes('/info') ? { attributes: null } : [] });
  }
  if (url.includes('/info')) {
    const m = url.split('/tokens/')[1].split('/')[0];
    return json({ data: { attributes: { symbol: m === SOL ? 'SOL' : m === USDC ? 'USDC' : 'RUG', name: 'x', gt_score: world.info[m].gt, holders: { count: 1000, distribution_percentage: { top_10: String(world.info[m].top10) } } } } });
  }
  if (url.includes('/pools?')) {
    const m = url.split('/tokens/')[1].split('/')[0];
    return json({ data: [{ attributes: { address: 'P', name: 'X / Y', reserve_in_usd: String(world.pools[m]), volume_usd: { h24: '1' } }, relationships: { dex: { data: { id: 'testdex' } } } }] });
  }
  if (opts.method === 'POST') {
    const body = JSON.parse(opts.body);
    if (body.method === 'getAccountInfo') {
      const m = world.mints[body.params[0]];
      return json({ result: { value: { owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', data: { parsed: { type: 'mint', info: { ...m } } } } } });
    }
    if (body.method === 'getTokenLargestAccounts') return json({ result: { value: [] } });
  }
  throw new Error(`Unmocked fetch: ${url}`);
};

const { checkSwap, toRaw, toUnits } = await import('../src/guard.js');
const { fmtAmount, renderReport } = await import('../src/format.js');
const statusOf = (r, id) => r.checks.find(c => c.id === id)?.status;

const { clearCache } = await import('../src/coingecko.js');

// The CoinGecko client memoises responses for 20s, which would leak one test's
// fixtures into the next. Start every test from a cold cache.
beforeEach(() => { world = baseWorld(); clearCache(); });

test('unit conversion is exact', () => {
  assert.equal(toRaw('1.5', 9), 1_500_000_000n);
  assert.equal(toRaw('0.000001', 6), 1n);
  assert.equal(toUnits('57402411', 6), 57.402411);
});

test('fair quote on a blue-chip pair is ALLOWED', async () => {
  world.outAmount = String(100 * 1e6 * 0.999); // 1 SOL -> 99.9 USDC
  const r = await checkSwap({ from: 'SOL', to: 'USDC', amount: 1 });
  assert.equal(r.verdict, 'ALLOW');
  assert.equal(statusOf(r, 'price_deviation'), 'pass');
  assert.equal(statusOf(r, 'mint_authority'), 'info'); // trusted stablecoin issuer
});

test('quote 8% below market is BLOCKED', async () => {
  world.outAmount = String(92 * 1e6);
  const r = await checkSwap({ from: 'SOL', to: 'USDC', amount: 1 });
  assert.equal(r.verdict, 'BLOCK');
  assert.equal(statusOf(r, 'price_deviation'), 'block');
});

test('quote 2% below market is a WARNING', async () => {
  world.outAmount = String(98 * 1e6);
  const r = await checkSwap({ from: 'SOL', to: 'USDC', amount: 1 });
  assert.equal(r.verdict, 'WARN');
});

test('risky long-tail token gets flagged even with a fair quote', async () => {
  world.outAmount = String(10000 * 1e6); // 1 SOL ($100) -> 10,000 RUG ($100)
  const r = await checkSwap({ from: 'SOL', to: RUG, amount: 1 });
  assert.equal(statusOf(r, 'price_deviation'), 'pass');
  assert.equal(statusOf(r, 'freeze_authority'), 'warn');
  assert.equal(statusOf(r, 'gt_score'), 'warn');
  assert.equal(statusOf(r, 'holder_concentration'), 'warn');
  assert.equal(r.verdict, 'WARN');
});

test('trade too large for pool liquidity is BLOCKED', async () => {
  world.outAmount = String(500000 * 1e6); // 50 SOL ($5,000) into a $40k pool
  const r = await checkSwap({ from: 'SOL', to: RUG, amount: 50 });
  assert.equal(statusOf(r, 'pool_share'), 'block');
  assert.equal(r.verdict, 'BLOCK');
});

test('high router price impact is BLOCKED', async () => {
  world.outAmount = String(100 * 1e6);
  world.impact = '0.07';
  const r = await checkSwap({ from: 'SOL', to: 'USDC', amount: 1 });
  assert.equal(statusOf(r, 'price_impact'), 'block');
});

test('every non-info check carries evidence', async () => {
  world.outAmount = String(10000 * 1e6);
  const r = await checkSwap({ from: 'SOL', to: RUG, amount: 1 });
  for (const c of r.checks.filter(c => c.status !== 'unavailable')) assert.ok(c.evidence, `${c.id} has no evidence`);
});

test('large amounts never print in exponent notation', () => {
  // BONK-scale amounts used to render as "3.89918e+8" in the CLI headline.
  assert.equal(fmtAmount(389_918_000), '389,918,000');
  assert.equal(fmtAmount(361_500_000_000), '361,500,000,000');
  assert.equal(fmtAmount(0.0000182), '0.0000182');
});

test('rendered report is readable for a long-tail token', async () => {
  world.outAmount = String(10_000 * 1e6);
  const r = await checkSwap({ from: 'SOL', to: RUG, amount: 1 });
  delete r.quote;
  const out = renderReport(r);
  assert.ok(!/e\+\d/.test(out), `exponent notation leaked into the report:\n${out}`);
  assert.match(out, /^(ALLOW|WARN|BLOCK)\b/m);
});

test('missing holder data is unavailable, never a pass', async () => {
  // Regression: an empty getTokenLargestAccounts response used to return 0%,
  // which rendered as "supply is reasonably distributed".
  const { getTop10Share } = await import('../src/solana.js');
  assert.equal(await getTop10Share('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', '1000000'), null);

  world.outAmount = String(10000 * 1e6);
  world.emptyMarket = true;
  const r = await checkSwap({ from: 'SOL', to: RUG, amount: 1 });
  const c = r.checks.find(x => x.id === 'holder_concentration');
  assert.ok(c, 'holder_concentration check is present');
  assert.equal(c.status, 'unavailable');
});

test('no pool coverage blocks instead of passing silently', async () => {
  world.outAmount = String(10000 * 1e6);
  world.emptyMarket = true;
  const r = await checkSwap({ from: 'SOL', to: RUG, amount: 1 });
  const liq = r.checks.find(x => x.id === 'liquidity');
  assert.ok(liq, 'liquidity check is present even with no pool data');
  assert.equal(liq.status, 'block');
  assert.equal(r.verdict, 'BLOCK');
});

test('summary names checks that could not run', async () => {
  // With holder data missing, the verdict stands on what ran, but the summary
  // must say the concentration check was skipped rather than imply full coverage.
  world.outAmount = String(10000 * 1e6);
  world.emptyMarket = true;
  const r = await checkSwap({ from: 'SOL', to: RUG, amount: 1 });
  assert.match(r.summary, /Not verified:/);
  assert.ok(r.meta.unverified.some(u => u.id === 'holder_concentration'));
});

test('a clean trade still ALLOWs with data, and says nothing unverified', async () => {
  world.outAmount = String(100 * 1e6 * 0.999);
  const r = await checkSwap({ from: 'SOL', to: 'USDC', amount: 1 });
  assert.equal(r.verdict, 'ALLOW');
  assert.deepEqual(r.meta.unverified, []);
  assert.doesNotMatch(r.summary, /Not verified:/);
});
