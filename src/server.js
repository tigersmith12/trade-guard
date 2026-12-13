// HTTP API + web demo.
//   GET /api/check?from=SOL&to=USDC&amount=1&slippage=50
//   GET /api/token?token=<mint|symbol>
//   GET /api/swap?from=SOL&to=USDC&amount=1&wallet=<pubkey>   (build + simulate only)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSwap, assessToken } from './guard.js';
import { guardedSwap } from './swap.js';
import { coingeckoMode } from './coingecko.js';
import { SYMBOL_BY_MINT } from './config.js';

const PORT = Number(process.env.PORT || 8787);
const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };

const send = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify(obj));
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const q = Object.fromEntries(url.searchParams);
  try {
    if (url.pathname === '/api/health') return send(res, 200, { ok: true, coingeckoMode: coingeckoMode() });
    if (url.pathname === '/api/tokens') return send(res, 200, Object.entries(SYMBOL_BY_MINT).map(([mint, symbol]) => ({ symbol, mint })));
    if (url.pathname === '/api/check') {
      const r = await checkSwap({ from: q.from, to: q.to, amount: q.amount, slippageBps: q.slippage });
      delete r.quote;
      return send(res, 200, r);
    }
    if (url.pathname === '/api/token') return send(res, 200, await assessToken(q.token));
    if (url.pathname === '/api/swap') {
      // Never executes from the web: build + simulate for the connected wallet only.
      const r = await guardedSwap({ from: q.from, to: q.to, amount: q.amount, slippageBps: q.slippage, publicKey: q.wallet, allowWarn: q.allowWarn === 'true', execute: false });
      delete r.report.quote;
      return send(res, 200, r);
    }
    const file = path.join(PUB, url.pathname === '/' ? 'index.html' : path.normalize(url.pathname));
    if (!file.startsWith(PUB) || !fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    send(res, 400, { error: e.message });
  }
}).listen(PORT, () => console.log(`Trade Guard running on http://localhost:${PORT} (CoinGecko mode: ${coingeckoMode()})`));
