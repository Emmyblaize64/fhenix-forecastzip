---
name: Round Price Encoding
description: How the contract stores prices and timestamps; which UI Round fields are not tracked on-chain.
---

## Price encoding

Contract: `uint64` with 6-decimal fixed-point
- `$3,000.50` → `3_000_500_000n` on-chain
- Conversion to JS: `Number(contractPrice) / 1_000_000`
- Conversion from JS: `BigInt(Math.round(price * 1_000_000))`

## Timestamp encoding

Contract: `uint64` Unix timestamp (seconds)
- Conversion to ISO string: `new Date(Number(ts) * 1000).toISOString()`

## RoundStatus enum (IFhenixForecast.sol)

| uint8 | Contract name | UI status |
|-------|--------------|-----------|
| 0 | Open | "open" |
| 1 | Locked | "locked" |
| 2 | Revealing | "scoring" |
| 3 | Scoring (unused) | "scoring" |
| 4 | Closed | "closed" |

## Fields NOT tracked on-chain (UI type vs. contract)

- `Round.prizePool` — defaults to 0; not stored in RoundManager
- `Round.createdAt` — approximated as `unlockTimestamp - 24h`; not stored
- `Round.assetName` — derived from `assetSymbol` via a lookup map; not stored
- `LeaderboardEntry.weeklyPoints` / `monthlyPoints` — not tracked; defaults to 0
- `User.avgAccuracyPct` — not tracked; defaults to 0
- `User.joinedAt` — not tracked; defaults to epoch

**Why:** The contract is optimised for gas efficiency and only stores what's needed for scoring logic. UI-only fields were acceptable mock approximations in the prototype.
