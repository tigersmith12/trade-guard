#!/usr/bin/env bash
# Guided setup: installs dependencies, asks for your CoinGecko API key (shown as
# *), writes .env with owner-only permissions, and runs the offline tests.
# The key is never printed or passed as a command-line argument.
set -u
cd "$(dirname "$0")/.."

command -v node > /dev/null 2>&1 || { echo "Node.js 20+ is required. Install it, then rerun this script."; exit 1; }

# Read a secret from the terminal, echoing one * per character.
# Enter finishes; Backspace deletes; Ctrl+C aborts and restores the terminal.
read_secret() {
  local prompt="$1" value="" ch old
  if [ ! -t 0 ]; then IFS= read -r -s value; printf '%s' "$value"; return; fi
  old=$(stty -g)
  trap 'stty "$old" 2>/dev/null; echo; exit 130' INT TERM
  printf '%s' "$prompt" >&2
  stty -echo -icanon min 1 time 0
  while IFS= read -r -n1 ch; do
    if [ -z "$ch" ]; then break; fi                       # Enter
    if [ "$ch" = $'\177' ] || [ "$ch" = $'\b' ]; then     # Backspace
      if [ -n "$value" ]; then value=${value%?}; printf '\b \b' >&2; fi
    else
      value+="$ch"; printf '*' >&2
    fi
  done
  stty "$old"
  trap - INT TERM
  printf '\n' >&2
  printf '%s' "$value"
}

echo "Trade Guard setup"
echo

if [ -f .env ] && grep -q '^COINGECKO_API_KEY=.\+' .env; then
  read -r -p "A key is already saved in .env. Replace it? [y/N] " again
  case "$again" in y|Y) ;; *) echo "Keeping the existing key."; SKIP_KEY=1 ;; esac
fi

if [ "${SKIP_KEY:-0}" != 1 ]; then
  KEY=$(read_secret "CoinGecko API key (input shown as *, press Enter to skip for keyless mode): ")
  KEY=${KEY//[[:space:]]/}
  umask 077
  if [ ! -f .env ]; then cp .env.example .env; fi
  tmp=$(mktemp)
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      COINGECKO_API_KEY=*) printf 'COINGECKO_API_KEY=%s\n' "$KEY" ;;
      *) printf '%s\n' "$line" ;;
    esac
  done < .env > "$tmp"
  mv "$tmp" .env
  chmod 600 .env
  if [ -n "$KEY" ]; then echo "Saved to .env as ********"; else echo "No key entered. Running in keyless mode (reduced data)."; fi
  KEY=""
fi

if [ ! -d node_modules ]; then npm install --no-audit --no-fund || exit 1; fi

npm test && echo && echo "Setup complete. Next: ./scripts/demo.sh   (or: set -a; . ./.env; set +a; npm start)"
