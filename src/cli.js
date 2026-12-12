#!/usr/bin/env node
// trade-guard CLI
//   trade-guard check SOL USDC 1.5 [--slippage 50] [--json]
//   trade-guard token <mint|symbol> [--json]
//   trade-guard swap SOL USDC 0.1 [--wallet <pubkey>] [--allow-warn] [--execute]
import { checkSwap, assessToken } from './guard.js';
import { guardedSwap } from './swap.js';
import { renderReport, renderToken } from './format.js';

const argv = process.argv.slice(2);
const flags = {};
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    const k = a.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--') && ['slippage', 'wallet'].includes(k)) { flags[k] = next; i++; } else flags[k] = true;
  } else pos.push(a);
}
const [cmd, ...args] = pos;

const usage = `Trade Guard: pre-trade safety checks for Solana swaps, powered by CoinGecko.

  trade-guard check <from> <to> <amount> [--slippage bps] [--json]
  trade-guard token <mint|symbol> [--json]
  trade-guard swap  <from> <to> <amount> [--wallet pubkey] [--allow-warn] [--execute] [--json]

Exit codes for check/swap: 0 = ALLOW, 1 = WARN, 2 = BLOCK, 3 = error.`;

try {
  if (cmd === 'check') {
    const [from, to, amount] = args;
    if (!amount) throw new Error('Usage: trade-guard check <from> <to> <amount>');
    const r = await checkSwap({ from, to, amount, slippageBps: flags.slippage });
    if (flags.json) { delete r.quote; console.log(JSON.stringify(r, null, 2)); } else console.log(renderReport(r));
    process.exit({ ALLOW: 0, WARN: 1, BLOCK: 2 }[r.verdict]);
  } else if (cmd === 'token') {
    const t = await assessToken(args[0]);
    console.log(flags.json ? JSON.stringify(t, null, 2) : renderToken(t));
  } else if (cmd === 'swap') {
    const [from, to, amount] = args;
    if (!amount) throw new Error('Usage: trade-guard swap <from> <to> <amount>');
    const res = await guardedSwap({ from, to, amount, slippageBps: flags.slippage, publicKey: flags.wallet, allowWarn: !!flags['allow-warn'], execute: !!flags.execute });
    if (flags.json) { delete res.report.quote; console.log(JSON.stringify(res, null, 2)); }
    else {
      console.log(renderReport(res.report));
      console.log(`\nAction: ${res.action.toUpperCase()}${res.reason ? ` · ${res.reason}` : ''}`);
      if (res.simulation) console.log(`Simulation: ${res.simulation.ok ? 'ok' : `failed ${JSON.stringify(res.simulation.err)}`}${res.simulation.unitsConsumed ? ` · ${res.simulation.unitsConsumed} CU` : ''}`);
      if (res.signature) console.log(`Signature: ${res.explorer}`);
    }
    process.exit({ ALLOW: 0, WARN: 1, BLOCK: 2 }[res.report.verdict]);
  } else {
    console.log(usage);
  }
} catch (e) {
  console.error(`Error: ${e.message}`);
  process.exit(3);
}
