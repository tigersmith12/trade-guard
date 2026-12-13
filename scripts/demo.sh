#!/usr/bin/env bash
# Demo runner for recording. Prints each command before running it, starts the
# web demo in the background, opens it, then runs the CLI checks.
# The key is loaded from .env silently and is never printed.
set -u
cd "$(dirname "$0")/.."

PORT="${PORT:-8787}"
# Example inputs for the recording. Set these to the two verdicts you confirmed live.
EX1_FROM="${EX1_FROM:-SOL}";  EX1_TO="${EX1_TO:-USDC}";  EX1_AMOUNT="${EX1_AMOUNT:-1}"
EX2_FROM="${EX2_FROM:-USDC}"; EX2_TO="${EX2_TO:-JUP}";   EX2_AMOUNT="${EX2_AMOUNT:-500}"

step() { printf '\n\033[1m$ %s\033[0m\n' "$*"; }
run()  { step "$*"; "$@"; }

if [ ! -f .env ]; then
  echo "Missing .env. Run: cp .env.example .env   and add your CoinGecko key."
  exit 1
fi
set -a; . ./.env; set +a   # load settings without printing them

if [ ! -d node_modules ]; then run npm install --no-audit --no-fund; fi

run npm test

step "npm start   (web demo, running in the background)"
node src/server.js > "${TMPDIR:-/tmp}/trade-guard-web.log" 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null' EXIT

for _ in $(seq 1 30); do
  curl -s "http://localhost:$PORT/api/health" > /dev/null 2>&1 && break
  sleep 0.5
done
run curl -s "http://localhost:$PORT/api/health"
echo

step "open http://localhost:$PORT"
if command -v termux-open-url > /dev/null 2>&1; then
  termux-open-url "http://localhost:$PORT"
else
  echo "Open http://localhost:$PORT in your browser."
fi
sleep 5

run node src/cli.js check "$EX1_FROM" "$EX1_TO" "$EX1_AMOUNT" || true
sleep 3
run node src/cli.js check "$EX2_FROM" "$EX2_TO" "$EX2_AMOUNT" || true
sleep 3
run node src/cli.js token BONK || true

step "exit codes: 0 = ALLOW, 1 = WARN, 2 = BLOCK, 3 = error"
run node src/cli.js check "$EX1_FROM" "$EX1_TO" "$EX1_AMOUNT" > /dev/null; echo "exit=$?"

echo
echo "Web demo is still running at http://localhost:$PORT. Press Ctrl+C to stop."
wait "$SERVER_PID"
