// Central configuration. Every threshold can be overridden with an env var
// so a treasury, a bot or a cautious user can set their own policy.
const num = (name, fallback) => {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : Number(v);
};

export const config = {
  coingecko: {
    apiKey: process.env.COINGECKO_API_KEY || '',
    // "pro" (Analyst/Lite/hackathon keys), "demo" (free Demo keys) or "public" (no key).
    // Without a key the plan is always "public", so a copied .env.example with
    // COINGECKO_PLAN=pro and an empty key still works (no pro-host call without a key).
    plan: process.env.COINGECKO_API_KEY
      ? (process.env.COINGECKO_PLAN || 'pro').toLowerCase()
      : 'public',
  },
  solanaRpc: process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com',
  jupiterBase: process.env.JUPITER_API_URL || 'https://lite-api.jup.ag/swap/v1',
  policy: {
    // Quote vs CoinGecko fair value (negative = you get less than market)
    warnDeviationPct: num('TG_WARN_DEVIATION_PCT', 1.5),
    blockDeviationPct: num('TG_BLOCK_DEVIATION_PCT', 5),
    // Price impact reported by the router
    warnImpactPct: num('TG_WARN_IMPACT_PCT', 1),
    blockImpactPct: num('TG_BLOCK_IMPACT_PCT', 5),
    // Trade size as a share of the deepest pool's liquidity
    warnPoolSharePct: num('TG_WARN_POOL_SHARE_PCT', 2),
    blockPoolSharePct: num('TG_BLOCK_POOL_SHARE_PCT', 10),
    minLiquidityUsd: num('TG_MIN_LIQUIDITY_USD', 10000),
    minGtScore: num('TG_MIN_GT_SCORE', 30),
    warnTop10HolderPct: num('TG_WARN_TOP10_HOLDER_PCT', 50),
    defaultSlippageBps: num('TG_SLIPPAGE_BPS', 50),
  },
};

// Well-known Solana mints, so people can type a symbol instead of an address.
export const KNOWN_TOKENS = {
  SOL: 'So11111111111111111111111111111111111111112',
  WSOL: 'So11111111111111111111111111111111111111112',
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  USDT: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  PYUSD: '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo',
  JUP: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  BONK: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  WIF: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  JTO: 'jtojtomepa8beP8AuQc6eXt34Ff3ixgJLmuGhq7kBfC',
  PYTH: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3',
  RAY: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
  MSOL: 'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So',
  JITOSOL: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn',
};

// Issuers whose mint/freeze authority is expected (regulated stablecoins).
// A live authority on these is reported as info, not a warning.
export const TRUSTED_AUTHORITY_MINTS = new Set([
  KNOWN_TOKENS.USDC, KNOWN_TOKENS.USDT, KNOWN_TOKENS.PYUSD,
]);

export const SYMBOL_BY_MINT = Object.fromEntries(
  Object.entries(KNOWN_TOKENS).filter(([k]) => k !== 'WSOL').map(([k, v]) => [v, k === 'MSOL' ? 'mSOL' : k === 'JITOSOL' ? 'JitoSOL' : k]));

export function resolveMint(input) {
  if (!input) throw new Error('Missing token');
  const up = String(input).trim().toUpperCase();
  if (KNOWN_TOKENS[up]) return KNOWN_TOKENS[up];
  const s = String(input).trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) {
    throw new Error(`"${input}" is not a known symbol or a valid Solana mint address`);
  }
  return s;
}
