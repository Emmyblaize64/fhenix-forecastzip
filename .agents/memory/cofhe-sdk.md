---
name: CoFHE SDK Integration
description: How @cofhe/sdk@0.6.0 is wired into this Next.js project — client factory, chain imports, encryption flow, wagmi connect.
---

## Key imports (verified against SDK types)

```typescript
// Config + client creation
import { createCofheConfig, createCofheClient } from "@cofhe/sdk/web";

// Chain configs (NOT the same as viem chains — these have coFheUrl, verifierUrl, etc.)
import { sepolia as cofheSepolia, arbSepolia } from "@cofhe/sdk/chains";

// Encryption primitives
import { Encryptable } from "@cofhe/sdk";
```

## Client lifecycle

```typescript
const config = createCofheConfig({ supportedChains: [cofheSepolia, arbSepolia] });
const client = createCofheClient(config);
// Then, after wallet connects:
await client.connect(publicClient, walletClient); // wagmi clients work directly
// On disconnect:
client.disconnect();
```

## Encryption flow (from contract docstring)

```typescript
const priceInt = BigInt(Math.round(price * 1_000_000)); // 6-decimal fixed point
const [encryptedInput] = await client
  .encryptInputs([Encryptable.uint64(priceInt)])
  .execute() as Promise<any>;
// encryptedInput = { ctHash, securityZone, utype, signature } — the InEuint64 struct
```

## Singleton pattern

Use lazy singleton (`getCofheClient()` in `src/lib/cofhe.ts`) with `typeof window === "undefined"` guard. SSR returns null.

## State subscription

`client.subscribe(snapshot => {...})` and `client.getSnapshot()` expose `{ connected, connecting, ... }`.

**Why:** The SDK manages its own connection state internally — subscribing is better than tracking manually.

## How to apply

Wire `useCofheClient()` hook in any form that calls `encryptInputs`. Only allow submission when `cofheConnected === true`. The CoFHE client must connect to the chain before encryption can proceed (it fetches the FHE public key via `publicClient`).
