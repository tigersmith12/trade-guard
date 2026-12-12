// Guarded swap: the agent acts only when its own audit passes.
// The exact quote that was audited is the one turned into a transaction,
// so nothing can change between "checked" and "signed".
import fs from 'node:fs';
import { Connection, Keypair, VersionedTransaction } from '@solana/web3.js';
import bs58 from 'bs58';
import { config } from './config.js';
import { checkSwap } from './guard.js';
import { buildSwapTx } from './jupiter.js';
import { simulateTx } from './solana.js';

export function loadKeypair() {
  const raw = process.env.SOLANA_PRIVATE_KEY;
  const file = process.env.SOLANA_KEYPAIR_PATH;
  if (raw) return raw.trim().startsWith('[') ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw))) : Keypair.fromSecretKey(bs58.decode(raw.trim()));
  if (file) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, 'utf8'))));
  return null;
}

/**
 * @param {object} o
 * @param {string} o.from, o.to  symbols or mints
 * @param {number} o.amount      human units of the input token
 * @param {boolean} [o.execute]  actually sign and send (default: dry run)
 * @param {boolean} [o.allowWarn] proceed on WARN (default: only ALLOW)
 * @param {string} [o.publicKey] wallet to build/simulate for when no keypair is loaded
 */
export async function guardedSwap(o) {
  const report = await checkSwap(o);
  const allowed = report.verdict === 'ALLOW' || (report.verdict === 'WARN' && o.allowWarn);
  const result = { report, action: 'refused', reason: null, simulation: null, signature: null };

  if (!allowed) {
    result.reason = report.verdict === 'WARN' ? 'Verdict WARN and allowWarn is off' : 'Verdict BLOCK';
    return result;
  }

  const kp = loadKeypair();
  const owner = kp?.publicKey.toBase58() || o.publicKey;
  if (!owner) {
    result.action = 'approved';
    result.reason = 'Passed checks. Provide a wallet (SOLANA_KEYPAIR_PATH or --wallet) to build the transaction.';
    return result;
  }

  const txB64 = await buildSwapTx(report.quote, owner);
  const sim = await simulateTx(txB64);
  result.simulation = { ok: !sim?.value?.err, err: sim?.value?.err || null, unitsConsumed: sim?.value?.unitsConsumed ?? null, logsTail: (sim?.value?.logs || []).slice(-4) };

  if (!o.execute || !kp) {
    result.action = 'simulated';
    result.reason = !kp ? 'Dry run: no keypair loaded, transaction built and simulated only.' : 'Dry run: pass --execute to sign and send.';
    return result;
  }
  if (!result.simulation.ok) {
    result.action = 'refused';
    result.reason = `Simulation failed: ${JSON.stringify(result.simulation.err)}`;
    return result;
  }

  const tx = VersionedTransaction.deserialize(Buffer.from(txB64, 'base64'));
  tx.sign([kp]);
  const conn = new Connection(config.solanaRpc, 'confirmed');
  const sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: false, maxRetries: 3 });
  result.action = 'executed';
  result.signature = sig;
  result.explorer = `https://explorer.solana.com/tx/${sig}`;
  return result;
}
