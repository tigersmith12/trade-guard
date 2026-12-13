# Verdict reference

The full check table with the data source behind each number. Defaults are the policy a
fresh install ships with; every one is overridable by the operator.

| Check | Data source | WARN | BLOCK | Why it matters |
| --- | --- | --- | --- | --- |
| Quote vs market | Jupiter quote vs CoinGecko USD price of both legs | ≤ −1.5%, or ≥ +5% | ≤ −5% | You are being filled below fair value. A quote far *above* market is also a warning: it usually means a stale or manipulated price that will not survive execution. |
| Router price impact | Jupiter `priceImpactPct` | ≥ 1% | ≥ 5% | What the route itself says the trade costs in slippage. |
| Trade vs deepest pool | CoinGecko onchain pools `reserve_in_usd` | ≥ 2% of pool | ≥ 10% of pool | You are large relative to available liquidity, so your own exit moves the price. |
| Total liquidity | CoinGecko onchain pools | — | < $10,000 | Too thin to enter or leave without dumping the price. |
| Mint authority | Solana mint account | live (unless a known regulated stablecoin) | — | The issuer can mint more and dilute holders at will. |
| Freeze authority | Solana mint account | live (unless a known regulated stablecoin) | — | The issuer can freeze the token in the holder's wallet. Classic honeypot pattern. |
| Token-2022 permanent delegate | Solana mint extensions | — | present | A third party can move or burn tokens from any wallet, forever. |
| Token-2022 transfer fee | Solana mint extensions | fee > 0 | fee ≥ 5% | Every transfer is taxed, including the exit. |
| Token-2022 transfer hook | Solana mint extensions | program present | — | Transfers run custom code that could refuse the sell. |
| GT Score | CoinGecko token info `gt_score` | < 30 | — | CoinGecko/GeckoTerminal trust score. Low scores correlate with abandoned or manipulated markets. |
| Honeypot flag | CoinGecko token info | — | flagged | CoinGecko security data says holders cannot sell. |
| Holder concentration | CoinGecko token info, else Solana `getTokenLargestAccounts` | top 10 > 50% | — | A few wallets can dump on the buyer. Pool and exchange wallets are included, so this needs judgement. |
| Price coverage | CoinGecko | — | no price, or API unreachable | Fail closed. Without a market price there is nothing to verify the quote against. |
| Slippage tolerance | The request | > 3% (300 bps) | — | Wide tolerance is an invitation to be sandwiched. |

## Direction matters

Only the token the user **receives** can trap them. Authority and extension findings on
the input token are shown as `info`, not warnings, because the user is leaving that token,
not holding it. The exception is the price-coverage check, which is fatal on either side:
without prices on both legs there is no fair-value comparison.

## `info` and `unavailable` are not passes

`info` means the check ran and the finding is context, not risk (for example, a live mint
authority on USDC, which is expected for a regulated issuer). `unavailable` means the
check could not run at all (for example, liquidity without a CoinGecko key). Report both
as their own status. Never count them towards a pass.

An `unavailable` check does not turn a verdict into `BLOCK` on its own, except where the
number is required to judge the trade at all (price coverage). Instead it is collected into
`meta.unverified` and named in the summary as `Not verified: ...`. An `ALLOW` carrying
unverified checks means "what ran passed", not "everything passed".

## Free tier coverage

Without a CoinGecko key, these checks are `unavailable`: trade size vs deepest pool, the
total liquidity floor, GT Score, and the honeypot flag. Holder concentration falls back to
the Solana RPC and is `unavailable` if that returns nothing. Everything else runs offline
of CoinGecko's paid endpoints. A free Demo key enables the onchain set.

## Verdict aggregation

The worst status wins: `block` anywhere gives `BLOCK`, otherwise `warn` anywhere gives
`WARN`, otherwise `ALLOW`. `unavailable` never upgrades a verdict — but a check that
*could not* verify a required number is modelled as `block`, which is how fail-closed is
enforced. A missing price is a `block`, not an `unavailable`.

## What the audit cannot see

Be explicit about this when the user pushes on it:

- MEV, sandwich risk or mempool conditions beyond price impact.
- Anything off-chain: team, roadmap, social sentiment, unlock schedules.
- The user's own position size, cost basis or tax situation.
- Future price. This is a safety check, not a forecast.
