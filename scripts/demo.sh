#!/usr/bin/env bash
# The user-facing demo. Run this after ./scripts/termux-deps.sh and ./scripts/setup.sh.
#   1. runs the offline tests
#   2. starts the web demo and opens it
#   3. checks a live swap and a token
# Press Ctrl+C to stop the web demo.
set -u
cd "$(dirname "$0")/.."

PORT="${PORT:-8787}"
PAUSE="${PAUSE:-3}"
LOG="${TMPDIR:-/tmp}/trade-guard-web.log"

step() { printf '\n\033[1m== %s ==\033[0m\n' "$1"; }
show() { printf '\033[2m$ %s\033[0m\n' "$*"; }

# ---- preflight: tell the user what to run instead of failing mysteriously ----
if ! node -v > /dev/null 2>&1; then
  echo "Node.js is not working. Run: ./scripts/termux-deps.sh"; exit 1
fi
if [ ! -d node_modules ]; then
  echo "Packages are not installed. Run: ./scripts/termux-deps.sh"; exit 1
fi
if [ ! -f .env ]; then
  echo "No .env file yet. Run: ./scripts/setup.sh"; exit 1
fi
set -a; . ./.env; set +a   # loads settings silently; the key is never printed
if [ -z "${COINGECKO_API_KEY:-}" ]; then
  echo "No CoinGecko key in .env. Run: ./scripts/setup.sh"; exit 1
fi

# ---- 1. tests ----
step "1/3  Offline tests (no internet needed)"
show "npm test"
npm test
sleep "$PAUSE"

# ---- 2. web demo ----
step "2/3  Web demo"
show "npm start"
node src/server.js > "$LOG" 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null' EXIT
for _ in $(seq 1 30); do
  node -e "fetch('http://localhost:$PORT/api/health').then(()=>process.exit(0)).catch(()=>process.exit(1))" 2>/dev/null && break
  sleep 0.5
done
echo "Running at http://localhost:$PORT"
if command -v termux-open-url > /dev/null 2>&1; then
  termux-open-url "http://localhost:$PORT"
else
  echo "Open http://localhost:$PORT in your browser."
fi
sleep "$PAUSE"

# ---- 3. CLI checks ----
step "3/3  Command line"
show "node src/cli.js check SOL USDC 1"
node src/cli.js check SOL USDC 1
echo "Exit code: $?   (0 = ALLOW, 1 = WARN, 2 = BLOCK)"
sleep "$PAUSE"
show "node src/cli.js token BONK"
node src/cli.js token BONK
sleep "$PAUSE"

echo
echo "Web demo is still running at http://localhost:$PORT. Press Ctrl+C to stop."
wait "$SERVER_PID"
