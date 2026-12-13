# Running Swap Safety Check locally

Use this when the Trade Guard MCP tools are not connected. Needs Node 20 or newer.

## Set up

```bash
git clone https://github.com/tigersmith12/trade-guard
cd trade-guard
npm install
cp .env.example .env      # add a CoinGecko API key
export $(grep -v '^#' .env | xargs)
```

The CoinGecko key is optional. It is read from the environment, never from a file the agent
writes and never from the chat. With no key the audit still runs: prices come from
CoinGecko's free endpoint and all onchain chain reads still work, while liquidity, GT Score
and honeypot come back `unavailable` and are named in the summary. A free Demo key from
coingecko.com/en/api turns those checks on.

## Run a check

```bash
npm run check -- SOL BONK 25              # audit 25 SOL into BONK
npm run check -- SOL USDC 1.5 --slippage 100 --json
node src/cli.js token BONK                # risk profile without a quote
node src/cli.js swap SOL USDC 0.1 --wallet <pubkey>   # audit, build, simulate (no signing)
```

`--json` returns the full report object. Prefer it when you need exact numbers; prefer the
plain rendering when you are talking to a person.

## Exit codes

`check` and `swap` exit with a code that gates a shell script or bot:

| Exit | Verdict |
| --- | --- |
| 0 | ALLOW |
| 1 | WARN |
| 2 | BLOCK |
| 3 | Error (bad input, unreachable API, misconfiguration) |

```bash
npm run check -- USDC JUP 500 && ./execute-approved-swap.sh
```

Exit code 3 is **not** a pass. Treat any non-zero exit as "do not sign".

## Sending a transaction

Off by default. Two things are required at once: a configured keypair
(`SOLANA_KEYPAIR_PATH`) and an explicit `--execute` flag. Never enable this because a
report looked good; enable it only when the user asked for execution in this task.

## MCP mode

```bash
claude mcp add trade-guard -e COINGECKO_API_KEY=$COINGECKO_API_KEY \
  -- node /path/to/trade-guard/src/mcp.js
```

Exposes `check_swap`, `check_token` and `guarded_swap`.
