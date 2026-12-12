// Jupiter is the swap router whose quotes we audit.
import { config } from './config.js';
import { getJson } from './http.js';

export function quoteUrl({ inputMint, outputMint, amountRaw, slippageBps }) {
  const q = new URLSearchParams({ inputMint, outputMint, amount: String(amountRaw), slippageBps: String(slippageBps) });
  return `${config.jupiterBase}/quote?${q}`;
}

export async function getQuote(args) {
  const url = quoteUrl(args);
  const q = await getJson(url, { retries: 2 });
  if (!q?.outAmount) throw new Error(`Jupiter returned no route: ${q?.error || 'unknown error'}`);
  return { quote: q, url };
}

/** Build an unsigned swap transaction for a quote (base64). */
export async function buildSwapTx(quote, userPublicKey) {
  const d = await getJson(`${config.jupiterBase}/swap`, {
    method: 'POST',
    body: { quoteResponse: quote, userPublicKey, wrapAndUnwrapSol: true, dynamicComputeUnitLimit: true },
    retries: 1,
  });
  if (!d?.swapTransaction) throw new Error('Jupiter did not return a swap transaction');
  return d.swapTransaction;
}
