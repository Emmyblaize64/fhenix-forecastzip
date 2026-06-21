---
name: Hardhat private key handling
description: normalizeKey function, testnetAccounts() guard, oracle-as-deployer pattern, and getSigners() signer fix for single-wallet deployment
---

## Rules

**normalizeKey** strips leading `0x` (case-insensitive), trims whitespace, validates exactly 64 hex chars, and re-adds `0x`. Returns `null` for anything else. This catches the most common copy-paste mistakes (extra prefix, trailing newline, wrong format entirely).

**testnetAccounts()** calls `normalizeKey`; if the key is null it emits a `console.warn` and returns `[]` — so Hardhat loads without crashing even with a missing/invalid env key. Testnet deploy will fail at runtime (no signer), not at config parse time.

**Oracle fallback**: when `ORACLE_PRIVATE_KEY` is unset, oracle defaults to the deployer key. This produces `accounts: [deployerKey, deployerKey]`. Hardhat deduplicates identical private keys so `ethers.getSigners()` returns only ONE signer. The deploy script must handle this:
```typescript
const signers = await ethers.getSigners();
const deployer = signers[0];
const oracle = signers[1] ?? deployer; // safe fallback
```

**Why:** Hardhat's config validator rejects any key that is not exactly 32 bytes (64 hex chars) — it does NOT accept Base64, mnemonics, or other formats. Keys stored via Replit Secrets often arrive with `0x` prefix (66 chars), which is valid; keys stored in unexpected formats (e.g. 152-char strings) must be rejected early with a clear warning, not silently truncated.

**Public RPC**: `rpc.sepolia.org` returns 404 (dead). Use `https://ethereum-sepolia-rpc.publicnode.com` as the Sepolia fallback.

**How to apply:** Any future redeploy or config change involving private keys should go through `normalizeKey` before touching the `accounts` array. Always use `signers[1] ?? deployer` pattern in scripts, never destructuring with a fixed length.
