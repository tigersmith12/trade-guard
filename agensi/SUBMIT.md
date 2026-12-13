# Agensi submission kit: Solana Swap Safety Check

Everything for https://www.agensi.io/dashboard/submit, in the order the form asks.
Copy-paste each block. Character counts are noted where the form enforces a limit.

Assets live in this folder:

| Asset | Path | Form field |
| --- | --- | --- |
| Skill ZIP | `agensi/swap-safety-check.zip` | Step 1, upload |
| Logo 512×512 | `agensi/listing/logo-512.png` | Step 2, skill logo |
| Screenshot 1 | `agensi/listing/screenshot-1-terminal.png` | Step 2, first = cover |
| Screenshot 2 | `agensi/listing/screenshot-2-checks.png` | Step 2 |
| Screenshot 3 | `agensi/listing/screenshot-3-mcp.png` | Step 2 |
| Screenshot 4 | `agensi/listing/screenshot-4-free-tier.png` | Step 2, free tier |

Screenshots are rendered from `agensi/demo/*.txt`, which `agensi/tools/sample-run.mjs`
produces by running the real audit code. The numbers in the images are real output, so
keeping them in sync is a one-command job: `node agensi/tools/sample-run.mjs && python3
agensi/tools/render.py`.

---

## Step 1: Skill ZIP upload

Upload `agensi/swap-safety-check.zip`. The form reads `summary`, `version`, `tags`,
`keywords`, `use_cases` and `docs_url` from the frontmatter, so those should already be
filled.

**Agensi tools:** leave empty. This skill calls no Agensi-hosted tools; it talks to
CoinGecko, Jupiter and Solana RPC directly. Its network hosts are declared in the SKILL.md
`external_urls` field, which is what the security scan checks.

**Demo video:** optional, skip for the first submission. A 30-second recording of
`npm run check -- SOL BONK 50` is the highest-value thing to add later.

---

## Step 2: Skill details

**Skill name** (limit 60):

```
Solana Swap Safety Check
```

Alternative if you want keyword density: `Solana Swap Check: Rug Pull & Slippage Guard`
(48 chars).

**Summary** (limit 300, currently 252):

```
Audit a Solana swap quote before signing. Compares it to CoinGecko market prices, reads mint and freeze authority plus Token-2022 risks, sizes it against real pool liquidity, and returns ALLOW, WARN or BLOCK with a link to the data behind every number.
```

**What it does** (each starts with a verb):

1. Compares the router's quote against CoinGecko's onchain market price of both tokens, and blocks quotes more than 5% below fair value
2. Reads the output token's Solana mint account for live mint authority, live freeze authority and dangerous Token-2022 extensions
3. Sizes the trade against the deepest pool's real liquidity and warns when the trade is a large share of that pool
4. Screens trust signals: GeckoTerminal GT Score, the honeypot flag and top-10 holder concentration
5. Runs free with no API key or account: checks it cannot perform are reported as unavailable and named in the summary, never counted as passes
6. Fails closed: when it cannot verify a number it returns BLOCK rather than a guess, and an ALLOW with unverified checks says so
7. Returns ALLOW, WARN or BLOCK with an evidence link for every figure, plus exit codes a bot can gate execution on

**Who it's for** (four buyers):

| Kind of buyer | What they get | Request they could try |
| --- | --- | --- |
| Solana traders and DeFi users | A second opinion on a quote before they sign it | "Check 25 SOL to BONK before I sign" |
| Trading bot and agent developers | A verdict plus exit codes (0/1/2) to gate execution | "Add a pre-trade safety gate to my swap bot" |
| Telegram and Discord trading bot operators | A fail-closed check on every trade, with evidence for each block | "Is this quote my bot generated safe to submit?" |
| Analysts reviewing long-tail tokens | A token risk profile without quoting a trade | "Is BONK safe to hold right now?" |

**Full description:**

```
Every AI trading agent and Telegram bot on Solana signs swaps with no second opinion. A thin pool, a stale route, a live freeze authority or a 7% sandwich drains them quietly. This skill sits between "got a quote" and "signed it" and returns one of three verdicts.

It compares the router's quote to CoinGecko's onchain market price of both legs and blocks quotes more than 5% below fair value. It reads the output token's mint account directly from Solana for mint authority, freeze authority and dangerous Token-2022 extensions (permanent delegate, transfer fee, transfer hook). It sizes the trade against the deepest pool's real liquidity and warns when the trade is a large share of that pool. It checks GeckoTerminal GT Score, the honeypot flag and holder concentration. When it cannot verify a number, it blocks rather than guesses.

Output is a verdict plus a list of checks, each with a status, a plain-English reason and an evidence link to the endpoint that produced the number, so every figure can be audited. Thresholds are policy, not opinion: all fourteen are configurable per deployment.

It is free to run: no API key and no account are required, and a free CoinGecko Demo key only adds liquidity, trust score and honeypot coverage. Whatever a deployment cannot check is reported as unavailable and named in the summary, so an ALLOW never overstates what was verified.

Where it stops: it does not predict price, it does not give financial advice, and it never signs a transaction unless the user explicitly asked for execution and the audit passed. It covers Solana only.
```

**Technical details:**

```
Runtime: Node.js 20+ for the CLI path, or any MCP client for the tool path.

Files: SKILL.md (instructions), references/verdicts.md (every check, threshold and data source), references/local-cli.md (setup, flags, exit codes).

Entry points:
- MCP server: node src/mcp.js, exposing check_swap, check_token and guarded_swap
- CLI: npm run check -- SOL BONK 25 (exit 0 ALLOW, 1 WARN, 2 BLOCK, 3 error)
- HTTP: GET /api/check?from=SOL&to=BONK&amount=25

Setup: npm install. COINGECKO_API_KEY is optional. With no key, prices come from CoinGecko's free endpoint and every Solana chain read still works, so quote-vs-market and all authority checks run. A free CoinGecko Demo key turns on the onchain set: pool liquidity, trade-vs-pool sizing, GT Score and honeypot data. Checks that cannot run are reported as unavailable and named in the summary, never counted as passes.

Thresholds: TG_WARN_DEVIATION_PCT, TG_BLOCK_DEVIATION_PCT, TG_WARN_IMPACT_PCT, TG_BLOCK_IMPACT_PCT, TG_WARN_POOL_SHARE_PCT, TG_BLOCK_POOL_SHARE_PCT, TG_MIN_LIQUIDITY_USD, TG_MIN_GT_SCORE and others, all documented in .env.example.
```

---

## Step 3: See it in action

**The request:**

```
I'm about to swap 0.5 SOL for BONK. Can you check the quote before I sign —
is there anything that should stop me?
```

**The result:**

```
## WARN: 0.5 SOL → 3,891,350 BONK

The quote itself is fine. The **token** is not clean: BONK currently has a live
freeze authority and a trust score of 22/100.

You pay $71.25 and receive $70.82 at CoinGecko prices (−0.60% vs market).
Worst case after 0.5% slippage: 3,871,890 BONK.

| Check | Status | What it found |
| --- | --- | --- |
| Quote vs market | pass | −0.60%, inside the 1.5% tolerance |
| Router price impact | pass | 0.310%, route via Raydium |
| BONK priced by CoinGecko | pass | $0.00001820 (onchain) |
| Mint authority | pass | renounced, supply cannot be inflated |
| Freeze authority | **warn** | live: the issuer can freeze BONK in your wallet |
| GT Score | **warn** | 22/100, below the policy minimum of 30 |
| Top 10 holders | **warn** | 61.0% of supply, highly concentrated |
| Trade vs deepest pool | pass | 0.12% of the $58,000 SOL/BONK pool |

Evidence for the blocking concerns:
- Freeze authority: https://explorer.solana.com/address/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263
- GT Score and holders: https://api.coingecko.com/api/v3/onchain/networks/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263/info

### What I would do

1. Treat the freeze authority as the headline risk: a token the issuer can freeze is a
   token that can be made unsellable while you hold it.
2. If you accept the risk, the trade is small relative to liquidity, so the pool is not a
   concern at 0.5 SOL.
3. Do not scale up. At 50 SOL this same trade becomes 12.28% of the deepest pool and the
   audit returns BLOCK.

*Price and onchain data by CoinGecko. This is a safety check, not financial advice.*
```

Why this example: it shows the all three verdicts are reachable, demonstrates a `WARN` that
a person has to decide on (not a mechanical block), and the file `agensi/demo/block.txt`
shows the same pair moving to `BLOCK` at ten times the size, which is what makes the
liquidity check concrete.

---

## Step 4: Compatibility

```
Universal SKILL.md standard. Works in Claude Code, Cursor, Codex CLI, VS Code Copilot and Gemini CLI. Needs Node.js 20+ for the CLI path, or the Trade Guard MCP server for the tool path. Free to run with no API key and no account: a free CoinGecko Demo key only adds liquidity, trust score and honeypot checks, and the ones it cannot run are reported as unavailable rather than passed. Read-only against your machine: it never writes files and never signs a transaction without explicit approval. It fails closed when data is missing.
```

---

## Step 5: Pricing, tags, permissions

**Pricing model:** Free.

**Category:** Crypto & Web3. Fallbacks: Security, Data & Analytics, Code Quality & Review.

**Tags** (5): `solana`, `defi`, `trading`, `security`, `risk`

**Keywords** (6): `solana swap check`, `rug pull detection`, `honeypot check`, `slippage check`, `token safety`, `pre-trade risk`

**Use cases** (4):
- Check a Solana swap quote before signing it
- Screen a token for rug, honeypot or freeze-authority risk
- Measure a trade against real pool liquidity
- Verify slippage and price impact are sane

**Permissions**

*Requires:*
- Node.js 20+ or the Trade Guard MCP server

*Optional:*
- CoinGecko API key, free Demo tier: turns on pool liquidity, trade-vs-pool sizing, GT Score and honeypot checks
- Your own Solana RPC endpoint (defaults to public mainnet-beta)
- Solana keypair, only if you enable transaction execution

*Note for buyers:*

```
Works with no API key and no account: prices and all Solana authority checks run out of the box. A free CoinGecko Demo key adds liquidity, trust score and honeypot checks; without it those are reported as unavailable and named in the summary, never counted as passes. Execution is off by default and needs both a configured keypair and an explicit --execute flag.
```

*Tools used:* Terminal / Shell, Read Files, Network Access, Environment Variables.
Untick Write Files and Browser: the skill does not write files and does not open a browser.

*Needs access to* (Other tool):
- `api.coingecko.com`
- `pro-api.coingecko.com`
- `lite-api.jup.ag`
- `api.mainnet-beta.solana.com`

*File scopes:* leave empty. It reads no project files except an optional `.env` the user
creates themselves.

---

## Extra details: FAQ

**Does this skill sign or send transactions?**
No, not by itself. Execution requires two things at once: a keypair configured in the
environment and an explicit `--execute` flag (or `execute: true` on the MCP tool). Default
behaviour is: audit, build, simulate, stop.

**Which chains does it support?**
Solana only. The checks read SPL and Token-2022 mint accounts directly, so EVM tokens are
out of scope.

**What happens if CoinGecko is down or rate-limits me?**
The audit fails closed: the price-coverage check returns BLOCK because there is no market
price to verify the quote against. It never approves a trade it could not verify.

**Can I change the thresholds?**
Yes, all of them, through environment variables. A cautious treasury can tighten block
levels; an aggressive desk can loosen them. The defaults are documented in
`references/verdicts.md`.

**Does it catch MEV and sandwich attacks?**
Only indirectly, through the router's reported price impact and a slippage-tolerance check.
It does not inspect the mempool and does not simulate bundle ordering.

**Do I need to pay for a CoinGecko key?**
No. It runs with no key and no account. A free Demo key from coingecko.com/en/api adds the onchain checks: pool liquidity, trade-vs-pool sizing, GT Score and honeypot data. Paid tiers only raise rate limits.

**Is this financial advice?**
No. It reports what the data says about a specific trade and stops.

---

## Before you hit submit

- [ ] `npm test` passes (10 tests)
- [ ] `bash agensi/build.sh` rebuilds the zip cleanly
- [ ] Upload the four screenshots in order: terminal report, checks table, MCP JSON, free tier
- [ ] Logo uploaded at 512×512
- [ ] Nothing under "Agensi tools"
- [ ] Repo has a public URL in Settings: the docs_url points at
      https://github.com/tigersmith12/trade-guard, so the repo must be public before review
