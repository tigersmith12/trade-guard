# Swap Safety Check

A pre-trade safety audit for Solana swaps, packaged as an Agent Skill (SKILL.md).

## What it does

Before a swap is signed, it checks the quote against CoinGecko market prices, reads the
output token's Solana mint account (mint authority, freeze authority, Token-2022
extensions), sizes the trade against the deepest pool's real liquidity, and inspects
trust signals (GT Score, honeypot flag, holder concentration). It returns **ALLOW**,
**WARN** or **BLOCK**, and every number carries a link to the endpoint that produced it.

## Files

| File | Purpose |
| --- | --- |
| `SKILL.md` | The skill: metadata plus instructions the agent follows. |
| `references/verdicts.md` | Every check, threshold, data source and known limitation. |
| `references/local-cli.md` | How to run the audit from a local checkout. |

## Install

Drop the `swap-safety-check` folder into your agent's skills directory:

- Claude Code: `~/.claude/skills/`
- Project-scoped: `.claude/skills/` inside the repo

Then ask something in the trigger range, for example: "is this 25 SOL to BONK quote safe
to sign?"

## Requirements

Node 20+ if you use the CLI path. A CoinGecko API key is strongly recommended: without it
the audit degrades to aggregated prices and cannot check liquidity. The key is supplied
through the environment, never through the skill.

## Boundaries

It does not predict price, it does not give financial advice, and it never signs a
transaction the user has not explicitly approved. It fails closed: when it cannot verify a
number, it blocks.

Trade Guard reduces risk. It does not remove it.

## Source and licence

The underlying implementation is [Trade Guard](https://github.com/tigersmith12/trade-guard),
MIT licensed. This skill package restates how to drive it; it contains no code copied from
other marketplace listings.

Price and onchain data by CoinGecko.
