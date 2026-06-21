---
name: wagmi SSR flag breaks RainbowKit ModalContext on fresh page load
description: ssr:true in getDefaultConfig without cookieToInitialState causes React hydration mismatch, leaving all Web3 hooks on default values
---

**Rule:** Never use `ssr: true` in wagmi's `getDefaultConfig` (or `createConfig`) unless you also implement the full SSR cookie pattern — pass `cookieToInitialState(wagmiConfig, headers().get("cookie"))` as the `initialState` prop on `WagmiProvider` in the server layout.

**Why:** `ssr: true` switches wagmi to `cookieStorage`. Without `cookieToInitialState`, the server renders with no connection state while the client tries to hydrate with cookie data. React detects the mismatch and the entire `WagmiProvider` subtree gets default context values. All wagmi/RainbowKit hooks inside return their compile-time defaults (`isConnected: false`, `openConnectModal: null`, etc.) on the first render — the button renders but clicking does nothing. After Fast Refresh the client re-renders without SSR matching and works fine, masking the bug.

**How to apply:** In a pure client-side wallet integration (`"use client"` provider), omit `ssr: true` entirely. wagmi uses `localStorage` by default, which is correct for this pattern and avoids the hydration mismatch.

---

**Additional lesson — wagmi transport / dead RPC:**

`getDefaultConfig` without explicit `transports` falls back to viem's built-in chain RPC list. For Sepolia, viem defaults to `rpc.sepolia.org` which is currently returning 404. This causes every `useReadContract` call to fail silently: `data: undefined, isLoading: false, isError: true` — components show empty states with no visible error. Fix: always pass explicit `transports` to `getDefaultConfig`:

```typescript
import { http, fallback } from "wagmi";
transports: {
  [sepolia.id]: fallback([
    http("https://ethereum-sepolia-rpc.publicnode.com"),
    http("https://sepolia.drpc.org"),
    http("https://1rpc.io/sepolia"),
  ]),
  [arbitrumSepolia.id]: fallback([
    http("https://sepolia-rollup.arbitrum.io/rpc"),
    http("https://arbitrum-sepolia.drpc.org"),
  ]),
},
```
