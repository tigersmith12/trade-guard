---
name: swap-safety-check
description: Audits a Solana swap before it is signed by comparing the router quote with CoinGecko market prices and reading the output token's onchain facts, then returning ALLOW, WARN or BLOCK with evidence. Use when the user asks to check a Solana swap or quote, asks whether a token is safe to buy or is a rug or honeypot risk, wants slippage or price impact verified, or wants a trade reviewed before signing. Do not use for EVM chains, for other blockchains, for financial advice, or to sign a trade the user has not approved.
summary: Audit a Solana swap quote before signing. Compares it to CoinGecko market prices, reads mint and freeze authority plus Token-2022 risks, sizes it against real pool liquidity, and returns ALLOW, WARN or BLOCK with a link to the data behind every number.
version: 1.0.0
tags:
  - solana
  - defi
  - trading
  - security
  - risk
keywords:
  - solana swap check
  - rug pull detection
  - honeypot check
  - slippage check
  - token safety
  - pre-trade risk
use_cases:
  - Check a Solana swap quote before signing it
  - Screen a token for rug, honeypot or freeze-authority risk
  - Measure a trade against real pool liquidity
  - Verify slippage and price impact are sane
external_urls:
  - https://github.com
  - https://api.coingecko.com
  - https://pro-api.coingecko.com
  - https://lite-api.jup.ag
  - https://api.mainnet-beta.solana.com
  - https://explorer.solana.com
docs_url: https://github.com/tigersmith12/trade-guard
when_to_use: |
  - User asks to check, audit or sanity-check a Solana swap or quote before signing
  - User asks whether a token is safe to buy, or mentions rug, honeypot, scam, freeze or mint authority
  - User asks whether slippage, price impact or liquidity is acceptable for a trade
  - User pastes a Jupiter quote and asks if it is fair
  - Do NOT use for EVM or other chains, for price prediction or investment advice, or to send a transaction the user has not approved
allowed-tools:
  - check_swap
  - check_token
  - guarded_swap
---

# Swap Safety Check

A circuit breaker between "got a quote" and "signed it". It never predicts price. It
answers one question: is this specific swap, at this size, with this route, safe to sign
right now?

## The verdict contract

Every audit returns exactly one verdict:

| Verdict | Meaning | What you do |
| --- | --- | --- |
| `ALLOW` | Quote matches market value and no token risk was found | Report it. You may proceed if the user already asked you to. |
| `WARN` | Something is off but not fatal (thin-ish liquidity, live mint authority, wide slippage, GT Score below policy) | Report the warnings and ask the user how to proceed. Do not proceed on your own. |
| `BLOCK` | A check failed hard (quote far below market, honeypot, permanent delegate, thin liquidity, no price data) | Stop. Do not build, simulate or sign anything. Explain the blocking check and its evidence link. |

**Fail closed.** If data is missing, the verdict is not "probably fine" — it is `BLOCK`.
A token with no CoinGecko price cannot be verified, so it is blocked.

## Free tier is enough to start

No paid key is needed. The audit reads Solana mint accounts, authorities and Token-2022
extensions straight from the chain, and takes prices from CoinGecko's free endpoints, so the
quote-vs-market check and every authority check work with no signup at all.

A CoinGecko API key (the free Demo tier is fine) only adds the onchain endpoints:

| Capability | No key | Free Demo key |
| --- | --- | --- |
| Quote vs market, price impact, slippage | yes | yes |
| Mint authority, freeze authority, Token-2022 extensions | yes | yes |
| Trade size vs deepest pool | not verified | yes |
| Total liquidity floor | not verified | yes |
| GT Score, honeypot flag | not verified | yes |
| Top-10 holder concentration via CoinGecko | RPC fallback | yes |

Checks that cannot run are reported as `unavailable`, never as a pass, and the summary
ends with `Not verified: ...` so a reader can tell a green light from an unchecked one.
Say this plainly when it happens rather than implying full coverage, and mention that a
key turns those checks on.

## How to run it

Two equivalent surfaces. Prefer the tool call; fall back to the CLI only when the tools
are unavailable.

**1. MCP tools** (when the Trade Guard MCP server or Agensi tools are connected):

- `check_swap` with `{ from, to, amount, slippageBps? }`: full audit of a swap.
- `check_token` with `{ token }`: risk profile of a single token, no quote needed.
- `guarded_swap` with `{ from, to, amount, wallet?, allowWarn?, execute? }`: runs the
  audit and, **only if it passes**, builds and simulates the transaction for a wallet.

**2. Local CLI** (`npm install && npm run check -- <from> <to> <amount>`): see
`references/local-cli.md` for set-up, flags and exit codes.

`from` and `to` accept a symbol the server knows (`SOL`, `USDC`, `USDT`, `JUP`, `BONK`,
`WIF`, `JTO`, `PYTH`, `RAY`, `MSOL`, `JITOSOL`) or any Solana mint address. `amount` is in
human units of the input token, e.g. `1.5` SOL. `slippageBps` defaults to 50 (0.5%).

## Reading the report

Each check carries `status`, `title`, `detail` and `evidence`. Statuses are `pass`,
`info`, `warn`, `block` and `unavailable`. Only the token being **received** can trap the
user, so authority and extension risks on the output side are `warn`/`block`, while the
same findings on the input side are shown as `info`.

Report in this order:

1. **Verdict and one-line summary.**
2. **What was checked** — quote vs market, price impact, trade size vs deepest pool,
   liquidity, mint/freeze authority, Token-2022 extensions, GT Score, honeypot flag,
   holder concentration, price coverage.
3. **Blocking and warning checks** — the title, the plain-English detail, and the
   evidence link verbatim. Every number must keep its link.
4. **Numbers** — amount in, amount quoted out, worst case after slippage, USD both sides.
5. **Attribution line:** `Price and onchain data by CoinGecko.`

Never invent a number the report did not return. Never soften a `BLOCK` into a warning,
and never present an `unavailable` check as a pass. When `meta.unverified` is non-empty,
repeat it: an `ALLOW` with unverified checks is a green light on what ran, not a clean bill
of health.

## Boundaries

- **Never sign, send or approve a transaction** unless the user explicitly asked for
  execution *and* the audit returned `ALLOW` (or `WARN` and the user accepted it, with
  `allowWarn`). Default behaviour is dry run.
- **No financial advice.** State what the data says and stop. Do not say a token will go up
  or down, and do not size a trade for the user.
- **No credentials.** Never ask for a private key, seed phrase or API key. If a key is
  needed, it comes from the environment or from the platform's tool settings, never from
  the chat.
- **Solana only.** Do not stretch these checks to EVM chains or other networks.

## Thresholds

Every threshold is policy, not fact, and is configurable by the operator. Defaults:
quote more than 1.5% below market warns and 5% blocks; price impact at or above 1% warns
and 5% blocks; a trade at or above 2% of the deepest pool warns and 10% blocks; total
liquidity under $10,000 blocks; GT Score under 30 warns; top-10 holders above 50% warns;
slippage above 3% warns. See `references/verdicts.md` for the full table and the rationale
behind each one.

## Worked example

User: "I'm swapping 25 SOL for BONK through Jupiter, is this quote okay?"

```
check_swap { from: "SOL", to: "BONK", amount: 25, slippageBps: 50 }
```

Report:

```
WARN: Trade is 4.1% of the deepest pool; slippage tolerance is fine.

You pay 25 SOL ($4,250) and receive 812,400,000 BONK ($4,199) at CoinGecko prices,
-1.2% vs market. Worst case after 0.5% slippage: 808,338,000 BONK.

- Router price impact 0.42%: pass
- Quote vs market -1.20%: pass
- Trade vs deepest pool 4.10%: warn. Raydium SOL/BONK holds $103,600.
  https://api.coingecko.com/.../pools
- Freeze authority: none. Mint authority: renounced.
- GT Score 71/100: pass

Recommendation: split into two orders of ~12 SOL, or accept that a 4% pool share
means you are paying for your own slippage.

Price and onchain data by CoinGecko.
```

Note what happened: the verdict was `WARN`, so the agent reports and asks. It does not
sign, and it does not upgrade the pool-share warning to a block.
