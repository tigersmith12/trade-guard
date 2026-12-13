#!/usr/bin/env bash
# The demo, in order:
#   1. CLI-only test   (offline tests, then a live check from the command line)
#   2. Web test        (start the web demo, open it, and call its API)
#   3. Web output      (print the web result in the terminal)
# The web demo keeps running afterwards so you can test the site. Press Ctrl+C to stop.
# Run after ./scripts/termux-deps.sh and ./scripts/setup.sh.
set -u
cd "$(dirname "$0")/.."

PORT="${PORT:-8787}"
PAUSE="${PAUSE:-3}"
LOG="${TMPDIR:-/tmp}/trade-guard-web.log"
BASE="http://localhost:$PORT"

step() { printf '\n\033[1m== %s ==\033[0m\n' "$1"; }
show() { printf '\033[2m$ %s\033[0m\n' "$*"; }
get()  { node -e "fetch(process.argv[1]).then(r=>r.status).then(console.log,()=>console.log('unreachable'))" "$1"; }

# ---- preflight ----
if ! node -v > /dev/null 2>&1; then echo "Node.js is not working. Run: ./scripts/termux-deps.sh"; exit 1; fi
if [ ! -d node_modules ]; then echo "Packages are not installed. Run: ./scripts/termux-deps.sh"; exit 1; fi
if [ ! -f .env ]; then echo "No .env file yet. Run: ./scripts/setup.sh"; exit 1; fi
set -a; . ./.env; set +a   # loads settings silently; the key is never printed
if [ -z "${COINGECKO_API_KEY:-}" ]; then echo "No CoinGecko key in .env. Run: ./scripts/setup.sh"; exit 1; fi

# ---- 1. CLI-only test ----
step "1/3  CLI test"
show "npm test"
npm test
sleep "$PAUSE"
show "node src/cli.js check SOL USDC 1"
node src/cli.js check SOL USDC 1
echo "Exit code: $?   (0 = ALLOW, 1 = WARN, 2 = BLOCK, 3 = error)"
sleep "$PAUSE"

# ---- 2. Web test ----
step "2/3  Web test"
show "npm start"
node src/server.js > "$LOG" 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null' EXIT
for _ in $(seq 1 30); do
  node -e "fetch('$BASE/api/health').then(()=>process.exit(0)).catch(()=>process.exit(1))" 2>/dev/null && break
  sleep 0.5
done
echo "Web page:  $BASE  (HTTP $(get "$BASE/"))"
echo "Web API:   $BASE/api/check  (HTTP $(get "$BASE/api/check?from=SOL&to=USDC&amount=1"))"
if command -v termux-open-url > /dev/null 2>&1; then
  termux-open-url "$BASE"; echo "Opened in your browser."
else
  echo "Open $BASE in your browser."
fi
sleep "$PAUSE"

# ---- 3. Web output, shown in the terminal ----
step "3/3  Web output in the terminal"
show "GET /api/check?from=SOL&to=USDC&amount=1"
node -e "
(async () => {
  const r = await fetch(process.argv[1]).then(x => x.json()).catch(e => ({ error: e.message }));
  if (r.error) { console.log('Web API error: ' + r.error); return; }
  console.log(r.verdict + '  ' + r.trade.from.amount + ' ' + (r.trade.from.symbol || '') + ' -> ' + r.trade.to.quoted + ' ' + (r.trade.to.symbol || ''));
  console.log(r.summary);
  for (const c of r.checks) console.log('  [' + c.status + '] ' + c.title);
})();" "$BASE/api/check?from=SOL&to=USDC&amount=1"

echo
echo "Web demo is running at $BASE. Test it in your browser."
echo "Press Ctrl+C here when you are finished."
wait "$SERVER_PID"
