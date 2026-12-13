# Agensi submission kit: Swap Safety Check

Copy-paste source for the listing. Field limits: summary ≤ 300 chars, ≤ 10 tags,
≤ 10 keywords, ≤ 8 use cases, 100 files / 5 MB per upload, text files only.

Submit at https://www.agensi.io/dashboard/submit (sign-in required).

---

## Listing

Upload: `swap-safety-check.zip`

- **Name:** Swap Safety Check
- **Summary:** Audit a Solana swap quote before signing. Compares it to CoinGecko market prices, reads mint and freeze authority plus Token-2022 risks, sizes it against real pool liquidity, and returns ALLOW, WARN or BLOCK with a link to the data behind every number.
- **Pricing:** Free
- **Category 1:** Crypto & Web3
  *Fallbacks if that category does not exist: Security, Code Quality & Review, Data & Analytics. Pick whichever the form offers that fits closest.*
- **Tags:** solana, defi, trading, security, risk
- **Keywords:** solana swap check, rug pull detection, honeypot check, slippage check, token safety, pre-trade risk
- **Use cases:**
  - Check a Solana swap quote before signing it
  - Screen a token for rug, honeypot or freeze-authority risk
  - Measure a trade against real pool liquidity
  - Verify slippage and price impact are sane
- **Compatibility note:** Needs Node 20+ for the CLI path, or the Trade Guard MCP server for the tool path. Requires a CoinGecko API key for full coverage; degrades to aggregated prices without one. Read-only against the user's machine, never signs without explicit approval, fails closed when data is missing.
- **Docs URL:** https://github.com/tigersmith12/trade-guard
- **Logo:** 512×512 square, under 5 MB (to be added)
- **Description:** see below.

---

## Long description (paste into the Description field)

Every AI trading agent and Telegram bot on Solana signs swaps with no second opinion. A
thin pool, a stale route, a live freeze authority or a 7% sandwich drains them quietly.
This skill sits between "got a quote" and "signed it" and returns one of three verdicts.

It compares the router's quote to CoinGecko's onchain market price of both legs and blocks
quotes more than 5% below fair value. It reads the output token's mint account directly
from Solana for mint authority, freeze authority and dangerous Token-2022 extensions
(permanent delegate, transfer fee, transfer hook). It sizes the trade against the deepest
pool's real liquidity and warns when the trade is a large share of that pool. It checks
GeckoTerminal GT Score, the honeypot flag and holder concentration. When it cannot verify a
number, it blocks rather than guesses.

Output is a verdict plus a list of checks, each with a status, a plain-English reason and
an evidence link to the endpoint that produced the number, so every figure can be audited.

Where it stops: it does not predict price, it does not give financial advice, and it never
signs a transaction unless the user explicitly asked for execution and the audit passed. It
covers Solana only.

---

## Before you submit

- [ ] `npm test` passes (fixed: the script now globs the test files)
- [ ] `bash agensi/build.sh` builds a clean zip: single top-level folder, text only, no
      `.DS_Store`, no `node_modules`, no `.env`
- [ ] Security scan is clean: no credentials, no dangerous commands, no prompt-injection
      phrases, all nine network hosts declared in `external_urls`
- [ ] Repo has 2–4 screenshots in `docs/` (the README promises them)
- [ ] Logo exported at 512×512
