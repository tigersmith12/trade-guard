# Trade Guard

**A pre-trade safety check for Solana swaps, powered by CoinGecko.**

Before a wallet, bot or AI agent signs a swap, Trade Guard compares the router's quote with CoinGecko market prices and checks the output token's onchain facts. It returns **ALLOW**, **WARN** or **BLOCK**, and each check links to the data behind it.

Built for the Long Tail hackathon (CoinGecko API × Superteam), AI Agents track.

## Screenshots

**Terminal (Termux):** setup and tests, a CLI check, and the end of the demo.

![Setup, tests and CLI check](docs/01-setup-and-tests.png)
![CLI check with evidence](docs/02-cli-check.png)
![End of the terminal demo](docs/03-terminal-demo-end.png)

**Web demo (phone browser):** the page, the searchable token dropdown, and a verdict.

![Web demo home](docs/04-web-home.png)
![Token dropdown](docs/05-token-dropdown.png)
![Checking a swap](docs/07-web-checking.png)
![Verdict](docs/08-web-verdict.png)
![Checks and evidence](docs/09-web-checks.png)

## The problem

AI trading agents and Telegram bots on Solana sign swaps without a second opinion. A thin pool, a stale route, a token with a live freeze authority, or a wide slippage setting can lose money quietly.

## What it does

- **Compares the quote to market value.** The Jupiter quote is priced against CoinGecko onchain USD prices for both legs.
- **Reads the output token's mint account on Solana.** It checks mint and freeze authority, and Token-2022 extensions (permanent delegate, transfer fee, transfer hook).
- **Sizes the trade against pool liquidity.** It uses CoinGecko onchain pool data.
- **Checks trust signals.** It uses the GeckoTerminal GT Score, the honeypot flag and holder concentration.
- **Fails closed.** If it can't price one side of the trade, it blocks the trade instead of approving it.

It ships as a CLI, an HTTP API, a web demo and an MCP server, so it can be used from Claude, Cursor, Solana Agent Kit or a custom bot.

## Getting started

Requires Node 20 or newer.

```bash
git clone https://github.com/tigersmith12/trade-guard.git
cd trade-guard
./scripts/setup.sh          # installs packages, asks for your CoinGecko key (shown as *), runs the tests
./scripts/demo.sh           # CLI test, web demo, and the web result in the terminal
```

### On Linux (desktop)

1. Install Node.js 20 or newer from [nodejs.org](https://nodejs.org), then check it: `node -v` should print `v20` or higher.
2. Clone and set up:

```bash
git clone https://github.com/tigersmith12/trade-guard.git
cd trade-guard
./scripts/setup.sh          # installs packages, asks for your CoinGecko key (shown as *), runs the tests
./scripts/demo.sh           # CLI test, web demo, and the web result in the terminal
```

3. Open `http://localhost:8787` in your browser. `demo.sh` prints this address; it keeps running until you press Ctrl+C.

Press Enter at the key prompt to skip it and run in keyless mode. Keyless mode works, but it skips the liquidity, GT Score and holder checks. You can add a key later by running `./scripts/setup.sh` again.

**Tested on Linux only.** macOS and Windows have not been tested yet. The scripts are bash scripts, so Windows needs WSL or Git Bash. They don't run in PowerShell or Command Prompt. If a script fails on your system, please open an issue.

### On Windows (Node only, untested)

This uses Node directly, without the bash scripts. It hasn't been tested on Windows yet.

1. Install Node.js 20 or newer from [nodejs.org](https://nodejs.org). Open a new PowerShell window and check it with `node -v`.
2. Get the code, either with `git clone https://github.com/tigersmith12/trade-guard.git` or by downloading the ZIP from GitHub and extracting it. Then open that folder:

```powershell
cd trade-guard
npm install
npm test
```

If PowerShell blocks `npm` with an execution-policy error, run `npm.cmd install` and `npm.cmd test` instead.

3. Set your key for this PowerShell window. The app reads settings from environment variables, not from `.env`, so set them each time you open a new window:

```powershell
$env:COINGECKO_API_KEY = "YOUR_COINGECKO_API_KEY"
$env:COINGECKO_PLAN = "pro"
```

4. Run a check, or start the web demo:

```powershell
node src/cli.js check SOL USDC 1
npm start
```

Then open `http://localhost:8787` in your browser. Press Ctrl+C to stop the web demo. The setup and demo scripts don't run on Windows.

### On Termux (Android)

```bash
git clone https://github.com/tigersmith12/trade-guard.git trade-guard
cd trade-guard
./scripts/termux-deps.sh    # installs Node.js, git, curl, nano, libicu, termux-api and the npm packages
./scripts/setup.sh          # asks for your CoinGecko key (shown as *) and runs the tests
./scripts/demo.sh           # CLI test, web demo, and the web result in the terminal
```

Press Ctrl+C to stop the web demo. `termux-api` lets `demo.sh` open the browser for you; it also needs the Termux:API app. Without it, open `http://localhost:8787` yourself. If a step is missing, `demo.sh` tells you which script to run.

The setup script saves the key to a git-ignored `.env` file with owner-only permissions. You can also do it by hand: `cp .env.example .env`, then add the key to `COINGECKO_API_KEY`.

Environment variables (see `.env.example`):

| Variable | Purpose |
|--|--|
| `COINGECKO_API_KEY` | Your CoinGecko key. Leave empty for keyless mode. |
| `COINGECKO_PLAN` | `pro` (Analyst / Lite keys, default) or `demo` (free Demo keys). Ignored when the key is empty. |
| `COINGECKO_MIN_INTERVAL_MS` | Minimum gap between CoinGecko calls, default `250`. |
| `SOLANA_RPC_URL` | Optional, default public mainnet-beta. |
| `SOLANA_KEYPAIR_PATH` | Optional, only for `swap --execute`. |
| `TG_*` | Optional policy thresholds, see the table below. |

A key is strongly recommended. Without one, Trade Guard still prices both legs with CoinGecko's aggregated price, but it doesn't check pool liquidity, GT Score or holder data. Those checks show as "unavailable".

## Usage

```bash
npm run check -- SOL USDC 1                              # audit a swap
node src/cli.js token BONK                               # risk profile of one token
node src/cli.js swap SOL USDC 0.1 --wallet <yourPubkey>  # audit → build → simulate (dry run)
npm start                                                # web demo at http://localhost:8787
```

`check` and `swap` exit with `0` = ALLOW, `1` = WARN, `2` = BLOCK, `3` = error, so a script can gate on the verdict:

```bash
node src/cli.js check USDC JUP 500 && ./my-bot-executes-swap.sh
```

### Sample output

Real output from `node src/cli.js check SOL USDC 1` on a phone (Termux), December 13, 2026. Prices change, so your numbers will differ. URLs are shortened here.

```
ALLOW  1 SOL → 58.0133 USDC
Quote matches the market and no token risks were found.

 ✔ Quote vs market: -0.33%
   You pay $58.18 and receive $57.99 at CoinGecko prices.
   ↳ https://api.coingecko.com/api/v3/onchain/simple/networks/solana/token_price/…
 ℹ Fair output ≈ 58.2049 USDC
   Quoted 58.0133; worst case after 0.5% slippage 57.7233.
 ✔ Router price impact 0.001%
   Route: BisonFi.
 ✔ [USDC] Priced by CoinGecko
   USDC = $0.9996 (coingecko-onchain).
 ℹ [USDC] Mint authority is live
   Expected for a regulated stablecoin issuer (BJE5MM…).
 ℹ [USDC] Freeze authority is live
   Expected for a regulated stablecoin issuer.
 ✔ [USDC] GT Score 79/100
   CoinGecko/GeckoTerminal trust score is healthy.
 ✔ [USDC] Top 10 holders: 42.9%
   Supply is reasonably distributed.
 ✔ [USDC] Trade is 0.00% of deepest pool
   MONERO / USDC on raydium-clmm holds $5,939,716,326.
 ℹ [SOL] Top 10 holders: 59.5%
   Highly concentrated supply; a few wallets can dump on you (pool and exchange wallets are included).

CoinGecko mode: pro · 4600 ms · Price and onchain data by CoinGecko (https://www.coingecko.com/en/api)
Exit code: 0   (0 = ALLOW, 1 = WARN, 2 = BLOCK, 3 = error)
```

### Use it from an AI agent (MCP)

```bash
claude mcp add trade-guard -e COINGECKO_API_KEY=$COINGECKO_API_KEY -- node /path/to/trade-guard/src/mcp.js
```

| Tool | What it does |
|--|--|
| `check_swap` | Full audit of a swap. Returns verdict, summary, and each check with its evidence. |
| `check_token` | Risk profile of one token. |
| `guarded_swap` | Runs `check_swap`. Only if it passes does it build and simulate the Jupiter transaction. It signs and sends only when a keypair is configured on the server and `execute: true`. |

The tool description tells the calling model to run `check_swap` before every swap and to never proceed on BLOCK.

## How the verdict is decided

| Check | Data | WARN | BLOCK |
|--|--|--|--|
| Quote vs market | Jupiter quote vs CoinGecko USD price of both legs | ≤ −1.5% (or ≥ +5%) | ≤ −5% |
| Router price impact | Jupiter `priceImpactPct` | ≥ 1% | ≥ 5% |
| Trade vs deepest pool | CoinGecko onchain pools `reserve_in_usd` | ≥ 2% of pool | ≥ 10% of pool |
| Total liquidity | CoinGecko onchain pools | | < $10,000 |
| Mint / freeze authority | Solana mint account | live (except known regulated stablecoins) | |
| Token-2022 extensions | Solana mint account | transfer fee, transfer hook | permanent delegate, fee ≥ 5% |
| Trust score | CoinGecko token info `gt_score` | < 30 | |
| Honeypot | CoinGecko token info | | flagged |
| Holder concentration | CoinGecko token info, or Solana RPC | top 10 > 50% | |
| Price coverage | CoinGecko | | no price or API unreachable (fail closed) |
| Slippage tolerance | request | > 3% | |

Every threshold can be changed with a `TG_*` variable (see `.env.example`). Token risks count only against the token you are **receiving**. Risks on the input token are shown as info.

## How it uses CoinGecko

CoinGecko data drives the verdict. The Analyst key is sent to `https://pro-api.coingecko.com/api/v3` with the `x-cg-pro-api-key` header. Demo keys use the public host with `x-cg-demo-api-key`. The host and header are chosen from `COINGECKO_PLAN`, so they always match the key type.

- `GET /onchain/simple/networks/solana/token_price/{addresses}`: onchain USD price, market cap, 24h volume and reserves for both legs. This is the fair value every quote is measured against, and it covers long-tail Solana tokens.
- `GET /simple/token_price/solana`: aggregated price, used as a fallback.
- `GET /onchain/networks/solana/tokens/{address}/info`: GT Score, holder distribution, honeypot flag, name and symbol.
- `GET /onchain/networks/solana/tokens/{address}/pools`: pool liquidity used to size the trade against the deepest pool.

Responses are cached in memory (20 s for prices, 5 min for token info, 1 min for pools), and outbound calls are spaced at least 250 ms apart. Every check includes a key-free endpoint link as evidence, and the output credits CoinGecko.

## How it uses Solana

- **Mint accounts** are read directly from Solana RPC (`getAccountInfo`, jsonParsed) for decimals, mint and freeze authority, token program and Token-2022 extensions.
- **Holder concentration** falls back to `getTokenLargestAccounts`.
- **Jupiter** (`lite-api.jup.ag`) supplies the route and quote that get audited.
- **Guarded execution** turns the exact audited quote into a versioned transaction, runs `simulateTransaction` on mainnet, and only then signs and sends it, if you asked for that. The web demo connects a Phantom wallet and simulates only. It never signs in the browser.

## Architecture

```
src/
  guard.js      core agent: checkSwap(), assessToken(), verdict policy
  coingecko.js  CoinGecko client (pro / demo / keyless), cached and rate-limited
  solana.js     mint parsing, holder concentration, simulation
  jupiter.js    quotes and swap transactions
  swap.js       guarded swap: audit → build → simulate → (sign & send)
  mcp.js        MCP server (check_swap, check_token, guarded_swap)
  server.js     HTTP API + static web demo
  cli.js        CLI with verdict exit codes
  config.js     env-driven settings and policy thresholds
public/index.html  web demo
test/guard.test.js offline tests with fixtures (ALLOW, WARN, BLOCK cases)
```

## Limitations

- **Live data needed.** The verdict depends on CoinGecko and Jupiter being reachable. If either is down, a trade that can't be verified is blocked.
- **Keyless mode is reduced.** Without a key, liquidity, GT Score and holder checks are "unavailable", and the public API is heavily rate-limited.
- **Not a guarantee.** It reduces risk; it doesn't remove it. It isn't financial advice.
- **Heuristic thresholds.** The defaults are starting points, not calibrated against a dataset. Tune them with `TG_*`.
- **Public RPC.** The default Solana RPC may refuse `getTokenLargestAccounts` for large tokens. Use your own `SOLANA_RPC_URL` for reliable holder data.
- **Fixture tests only.** `npm test` checks the verdict logic with mocked data. It does not call live APIs.

## Safety notes

- Keys are read from the environment only. `.env` and keypair files are git-ignored. Never commit them.
- The default mode is a dry run. Sending a transaction needs both a configured keypair and an explicit `--execute`.

## License

MIT
