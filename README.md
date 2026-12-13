# Trade Guard

**A pre-trade safety agent for Solana.** Before a wallet, bot or AI agent signs a swap, Trade Guard checks the quote against CoinGecko market prices and the token's onchain facts, then returns **ALLOW**, **WARN** or **BLOCK**. Every number it reports links to the data behind it.

Built for the Long Tail hackathon (CoinGecko API × Superteam), AI Agents track. All code was written from 1 December 2026 onward.

> Screenshots: `docs/` (add 2–4 images of the web demo and CLI here before submitting)

## Why

AI trading agents and Telegram bots on Solana sign swaps without a second opinion. A thin pool, a stale route, a token with a live freeze authority, or a 7% sandwich will drain them quietly. Trade Guard sits between "got a quote" and "signed it". It acts as a circuit breaker that:

- **compares the router's quote to market value** (CoinGecko onchain price) and blocks quotes that are too far below it,
- **reads the output token's mint account on Solana** for mint/freeze authority and dangerous Token-2022 extensions (permanent delegate, transfer fees, transfer hooks),
- **sizes the trade against real pool liquidity** from CoinGecko's onchain pools data,
- **checks trust signals**: GeckoTerminal GT Score, honeypot flag, holder concentration,
- **fails closed**: if it cannot verify a trade, it does not approve it.

It ships as an MCP server, a CLI, an HTTP API and a web demo, so it drops into Claude, Cursor, Solana Agent Kit or any custom bot.

It runs with no API key and no account. Prices come from CoinGecko's free endpoint and every Solana chain read works out of the box, so the quote-vs-market check and all authority checks run immediately. A free CoinGecko Demo key adds the onchain set: pool liquidity, trade-vs-pool sizing, GT Score and honeypot data. Checks that cannot run are reported as `unavailable` and named in the summary — never counted as passes.

## Quick start

```bash
git clone <this repo> && cd trade-guard
npm install
cp .env.example .env        # add your CoinGecko API key
export $(grep -v '^#' .env | xargs)

npm run check -- SOL USDC 1              # audit a swap
node src/cli.js token BONK               # risk profile of a token
node src/cli.js swap SOL USDC 0.1 --wallet <yourPubkey>   # audit → build → simulate
npm start                                # web demo at http://localhost:8787
npm test                                 # offline tests (no network, no key)
```

Requires Node 20+. Works without a key in a reduced mode (aggregated prices only, heavily rate-limited). With a key it uses CoinGecko's onchain endpoints for long-tail coverage, liquidity and security data.

### CLI exit codes

`check` and `swap` exit with `0` = ALLOW, `1` = WARN, `2` = BLOCK, `3` = error, so a shell script or bot can gate on it:

```bash
node src/cli.js check USDC JUP 500 && ./my-bot-executes-swap.sh
```

## Use it from an AI agent (MCP)

```bash
claude mcp add trade-guard -e COINGECKO_API_KEY=$COINGECKO_API_KEY -- node /path/to/trade-guard/src/mcp.js
```

Tools exposed:

| Tool | What it does |
|--|--|
| `check_swap` | Full audit of a swap (from, to, amount, slippageBps). Returns verdict, summary, checks with evidence. |
| `check_token` | Risk profile of a single token. |
| `guarded_swap` | Runs `check_swap`, and only if it passes builds and simulates the Jupiter transaction for a wallet. Signs and sends only when a keypair is configured on the server and `execute: true`. |

The tool description tells the calling model to run `check_swap` before every swap and never proceed on BLOCK.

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
| Holder concentration | CoinGecko token info / Solana RPC | top 10 > 50% | |
| Price coverage | CoinGecko | | no price / API unreachable (fail closed) |
| Slippage tolerance | request | > 3% | |

Every threshold is configurable with environment variables (see `.env.example`). Token risks only count against the token you are **receiving**; the input token's risks are shown as info.

## How CoinGecko API is used

CoinGecko data drives the verdict. Without it, Trade Guard refuses to approve anything.

- `GET /onchain/simple/networks/solana/token_price/{addresses}`: onchain USD price, market cap, 24h volume and reserves for both legs of the trade. This is the "fair value" that every quote is measured against, and it covers long-tail Solana tokens that aren't listed on centralized exchanges.
- `GET /simple/token_price/solana`: aggregated price, used as a fallback.
- `GET /onchain/networks/solana/tokens/{address}/info`: GT Score, holder distribution, honeypot flag, symbol and name.
- `GET /onchain/networks/solana/tokens/{address}/pools`: pool liquidity used to size the trade against the deepest pool.

Each check in a report includes the (key-free) endpoint URL that produced its number, and the UI and CLI show "Price and onchain data by CoinGecko" attribution.

## How Solana is used

- **Mint accounts** are read directly from Solana RPC (`getAccountInfo`, jsonParsed) for decimals, mint authority, freeze authority, token program and Token-2022 extensions.
- **Holder concentration** falls back to `getTokenLargestAccounts`.
- **Jupiter** provides the route and quote that is audited.
- **Guarded execution**: the exact quote that was audited is turned into a versioned transaction, **simulated on mainnet** (`simulateTransaction`), and only then signed with the configured keypair and sent. The web demo connects a Phantom wallet and simulates for it. It never signs from the browser.

## Architecture

```
src/
  guard.js      core agent: checkSwap(), assessToken(), verdict policy
  coingecko.js  CoinGecko client (pro / demo / keyless), cached
  solana.js     mint parsing, holder concentration, simulation
  jupiter.js    quotes and swap transactions
  swap.js       guarded swap: audit → build → simulate → (sign & send)
  mcp.js        MCP server (check_swap, check_token, guarded_swap)
  server.js     HTTP API + static web demo
  cli.js        CLI with verdict exit codes
public/index.html  web demo
test/           offline tests with fixtures (ALLOW, WARN, BLOCK cases)
```

## Publish as an agent skill (Agensi)

`agensi/` holds an upload-ready Agent Skill listing for the Agensi marketplace:

```bash
bash agensi/build.sh            # → agensi/swap-safety-check.zip
python3 agensi/check.py         # validate frontmatter, limits, zip, assets
```

The zip is a single `swap-safety-check/` folder with `SKILL.md` plus `references/`, text
only, well inside Agensi's 100 file / 5 MB limits. `agensi/SUBMIT.md` has every form field
(name, summary, what it does, buyers, demo session, permissions, FAQ) to paste into
https://www.agensi.io/dashboard/submit, and `agensi/listing/` has the logo and three
screenshots rendered from real audit output.

The skill wraps the same checks documented above and declares every network host it
touches in its frontmatter. Regenerate the demo output and images after changing
thresholds or report wording: `node agensi/tools/sample-run.mjs && python3
agensi/tools/render.py`. See `agensi/README.md` for the full layout.

## Safety notes

- Keys are read from the environment only. `.env` and keypair files are git-ignored. Never commit them.
- Default mode is dry run. Sending a transaction needs both a configured keypair and an explicit `--execute`.
- Trade Guard reduces risk; it does not remove it. It is not financial advice.

## License

MIT
