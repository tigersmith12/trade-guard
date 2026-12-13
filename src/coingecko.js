// CoinGecko API client. Works with a Pro/Analyst key, a Demo key or no key.
// Keyless mode only has the basic price endpoint, so deeper checks report
// "unavailable" instead of guessing.
import { config } from './config.js';
import { getJson } from './http.js';

const cg = config.coingecko;
const BASE = cg.plan === 'pro' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
const HEADERS = cg.apiKey
  ? { [cg.plan === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key']: cg.apiKey }
  : {};

export const coingeckoMode = () => (cg.apiKey ? cg.plan : 'public');
export const hasOnchainAccess = () => Boolean(cg.apiKey);

// Public, key-free reference for an evidence link (never includes the key).
const ref = (path) => `https://api.coingecko.com/api/v3/${path}`;

// In-memory TTL cache so repeated checks of the same token don't re-spend credits.
const cache = new Map();
// Simple rate limiter: spaces outbound CoinGecko calls at least N ms apart
// (default 250 ms, i.e. at most ~4 req/s). Override with COINGECKO_MIN_INTERVAL_MS.
const MIN_GAP_MS = Math.max(0, Number(process.env.COINGECKO_MIN_INTERVAL_MS ?? 250));
let nextSlot = 0;
async function throttle() {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + MIN_GAP_MS;
  if (wait) await new Promise(r => setTimeout(r, wait));
}

async function cgGet(path, ttlMs = 20000) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v;
  await throttle();
  const v = await getJson(`${BASE}/${path}`, { headers: HEADERS, retries: 2 });
  cache.set(path, { t: Date.now(), v });
  return v;
}

/**
 * USD prices for Solana mints. Prefers the onchain (GeckoTerminal) price,
 * which covers long-tail tokens, and falls back to the aggregated price.
 * Returns { [mint]: { usd, source, endpoint, marketCapUsd?, vol24hUsd?, reserveUsd? } }
 */
export async function getTokenPrices(mints) {
  const out = {};
  const list = [...new Set(mints)];
  if (hasOnchainAccess()) {
    const path = `onchain/simple/networks/solana/token_price/${list.join(',')}?include_market_cap=true&include_24hr_vol=true&include_total_reserve_in_usd=true`;
    try {
      const d = await cgGet(path);
      const a = d?.data?.attributes || {};
      for (const m of list) {
        const p = a.token_prices?.[m];
        if (p != null && Number(p) > 0) {
          out[m] = {
            usd: Number(p),
            source: 'coingecko-onchain',
            endpoint: ref(path),
            marketCapUsd: num(a.market_cap_usd?.[m]),
            vol24hUsd: num(a.h24_volume_usd?.[m]),
            reserveUsd: num(a.total_reserve_in_usd?.[m]),
          };
        }
      }
    } catch (e) { /* fall through to aggregated price */ }
  }
  const missing = list.filter(m => !out[m]);
  // Keyless access allows one contract address per call, so query one at a time.
  for (const m of missing) {
    const path = `simple/token_price/solana?contract_addresses=${m}&vs_currencies=usd&include_market_cap=true&include_24hr_vol=true`;
    try {
      const d = await cgGet(path);
      const row = d?.[m] || d?.[m.toLowerCase()];
      if (row?.usd > 0) {
        out[m] = { usd: row.usd, source: 'coingecko-aggregated', endpoint: ref(path), marketCapUsd: num(row.usd_market_cap), vol24hUsd: num(row.usd_24h_vol) };
      }
    } catch (e) {
      out[m] = { usd: null, error: e.status === 429 ? 'CoinGecko rate limit reached (add an API key)' : e.message, endpoint: ref(path) };
    }
  }
  return out;
}

/** Token profile: symbol, name, GeckoTerminal trust score, holders, authorities. */
export async function getTokenInfo(mint) {
  if (!hasOnchainAccess()) return null;
  const path = `onchain/networks/solana/tokens/${mint}/info`;
  const d = await cgGet(path, 300000);
  const a = d?.data?.attributes;
  if (!a) return null;
  return {
    symbol: a.symbol,
    name: a.name,
    gtScore: num(a.gt_score),
    holdersCount: num(a.holders?.count),
    top10Pct: num(a.holders?.distribution_percentage?.top_10),
    mintAuthority: a.mint_authority,
    freezeAuthority: a.freeze_authority,
    isHoneypot: a.is_honeypot,
    endpoint: ref(path),
  };
}

/** Deepest pools for a token, sorted by USD liquidity. */
export async function getTopPools(mint) {
  if (!hasOnchainAccess()) return null;
  const path = `onchain/networks/solana/tokens/${mint}/pools?page=1`;
  const d = await cgGet(path, 60000);
  const pools = (d?.data || []).map(p => ({
    address: p.attributes?.address,
    name: p.attributes?.name,
    dex: p.relationships?.dex?.data?.id,
    reserveUsd: num(p.attributes?.reserve_in_usd),
    vol24hUsd: num(p.attributes?.volume_usd?.h24),
    createdAt: p.attributes?.pool_created_at,
  })).filter(p => p.reserveUsd != null).sort((a, b) => b.reserveUsd - a.reserveUsd);
  return { pools, endpoint: ref(path) };
}

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
