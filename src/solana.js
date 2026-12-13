// Reads token facts straight from Solana: decimals, mint/freeze authority,
// Token-2022 extensions and holder concentration.
import { config } from './config.js';
import { getJson } from './http.js';

const NATIVE_SOL = 'So11111111111111111111111111111111111111112';
const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

async function rpc(method, params) {
  const d = await getJson(config.solanaRpc, {
    method: 'POST',
    body: { jsonrpc: '2.0', id: 1, method, params },
    retries: 2,
  });
  if (d?.error) throw new Error(`Solana RPC ${method}: ${d.error.message}`);
  return d.result;
}

export const explorerUrl = (addr) => `https://explorer.solana.com/address/${addr}`;

/** Parsed mint account. Throws if the address is not an SPL mint. */
export async function getMint(mint) {
  const r = await rpc('getAccountInfo', [mint, { encoding: 'jsonParsed', commitment: 'confirmed' }]);
  const v = r?.value;
  if (!v) throw new Error(`No account found on Solana for ${mint}`);
  const parsed = v.data?.parsed;
  if (parsed?.type !== 'mint') throw new Error(`${mint} is not a token mint`);
  const info = parsed.info;
  const exts = {};
  for (const e of info.extensions || []) exts[e.extension] = e.state || {};
  return {
    mint,
    decimals: info.decimals,
    supplyRaw: info.supply,
    mintAuthority: mint === NATIVE_SOL ? null : info.mintAuthority || null,
    freezeAuthority: mint === NATIVE_SOL ? null : info.freezeAuthority || null,
    program: v.owner === TOKEN_2022 ? 'token-2022' : 'spl-token',
    extensions: exts,
    explorer: explorerUrl(mint),
  };
}

/** Share of supply held by the 10 largest accounts (often includes pools/exchanges). */
export async function getTop10Share(mint, supplyRaw) {
  if (mint === NATIVE_SOL) return null;
  try {
    const r = await rpc('getTokenLargestAccounts', [mint, { commitment: 'confirmed' }]);
    const supply = BigInt(supplyRaw);
    if (supply === 0n) return null;
    const accounts = (r?.value || []).filter((a) => a && a.amount != null);
    // No accounts means we learned nothing. Returning 0 here would render as
    // "supply is reasonably distributed", which is a false pass on a safety
    // signal, so report the gap instead.
    if (accounts.length === 0) return null;
    const top = accounts.slice(0, 10).reduce((s, a) => s + BigInt(a.amount), 0n);
    return Number((top * 10000n) / supply) / 100;
  } catch {
    return null; // Public RPC often refuses this call for very large tokens
  }
}

export async function simulateTx(base64Tx) {
  return rpc('simulateTransaction', [base64Tx, { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed' }]);
}

export { rpc };
