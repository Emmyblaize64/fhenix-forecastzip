---
name: Contract Deployment Blocker
description: The Fhenix Forecast contracts are not deployed. All four address env vars default to "0x". Guards and graceful fallbacks are required.
---

## Environment variables needed (all currently "0x")

```
NEXT_PUBLIC_ROUND_MANAGER_ADDRESS
NEXT_PUBLIC_PREDICTION_VAULT_ADDRESS
NEXT_PUBLIC_SCORER_ADDRESS
NEXT_PUBLIC_SCORE_REGISTRY_ADDRESS
```

## Pattern: enabled guard

Every `useReadContract` and `useWriteContract` in `src/lib/contracts.ts` uses:

```typescript
query: { enabled: isContractConfigured(CONTRACT_ADDRESSES.X) }
```

Where `isContractConfigured` returns true only when addr starts with "0x" and has length 42. This prevents wagmi from calling address `0x0000...0000` (the zero address) on Sepolia.

**Why:** Without the guard, wagmi would attempt calls to the zero address, producing confusing RPC errors instead of graceful empty states.

## How to apply

When adding a new hook in contracts.ts, always add the `query.enabled` guard. When consuming a hook in a component, check `data === undefined` for the "not deployed" case and show an explicit empty/deployment-pending state — never fall back to mock data.

## Deployment checklist (when ready)

1. Deploy contracts from `contracts/` directory
2. Update `contracts/deployments/<network>.json`
3. Set all four `NEXT_PUBLIC_*_ADDRESS` env vars in Replit Secrets
4. The `isContractConfigured()` guard will automatically enable all queries
