# Wallet Integration — Setup Guide

This document covers everything needed to get wagmi + RainbowKit running against
CoFHE-supported testnets for Fhenix Forecast.

---

## 1. Install dependencies

```bash
npm install \
  @rainbow-me/rainbowkit@^2.2.4 \
  wagmi@^2.14.13 \
  viem@^2.23.10 \
  @tanstack/react-query@^5.67.2
```

Or copy the updated `package.json` and run:

```bash
npm install
```

---

## 2. Get a WalletConnect Project ID

1. Go to [cloud.walletconnect.com](https://cloud.walletconnect.com)
2. Create a free account and a new project
3. Copy the **Project ID**

---

## 3. Set environment variables

```bash
cp .env.local.example .env.local
```

Edit `.env.local`:

```env
NEXT_PUBLIC_WC_PROJECT_ID=paste_your_project_id_here
```

Without this, WalletConnect and mobile wallets won't open.
MetaMask (injected) works without a project ID.

---

## 4. Supported networks

Fhenix's CoFHE architecture deploys to standard public EVM testnets rather
than a dedicated Fhenix L1 — there's nothing to manually add to MetaMask.
Both networks below already ship as built-in chain definitions in viem, and
RainbowKit/MetaMask already know about them:

| Network | Chain ID | Notes |
|---|---|---|
| Ethereum Sepolia | `11155111` | Default target network |
| Arbitrum Sepolia | `421614` | Secondary CoFHE-supported network |

If a connected wallet is on any other network, the wrong-network banner
in `WalletConnectButton` prompts a one-click switch via wagmi's
`useSwitchChain()` — no manual RPC entry required.

---

## 5. Run the app

```bash
npm run dev
```

---

## File map

| File | Role |
|---|---|
| `src/lib/wagmi.ts` | Sepolia / Arbitrum Sepolia chain exports + `wagmiConfig` + `isCofheSupportedChain()` |
| `src/components/layout/Web3Provider.tsx` | `WagmiProvider` + `QueryClientProvider` + `RainbowKitProvider` |
| `src/components/layout/ThemeProvider.tsx` | Mounts `Web3Provider` inside `NextThemesProvider` |
| `src/hooks/useWallet.tsx` | Thin adapter — `useAccount` + `useDisconnect` + `useConnectModal` |
| `src/components/layout/WalletConnectButton.tsx` | Connect button, address dropdown, chain badge, wrong-network banner |
| `src/app/globals.css` | `@import "@rainbow-me/rainbowkit/styles.css"` at top |
| `next.config.ts` | webpack `resolve.fallback` for Node built-ins wagmi/viem need |

---

## What works now

- **MetaMask** connect / disconnect via RainbowKit modal
- **WalletConnect** (mobile wallets) via QR or deep link
- **Coinbase Wallet**, **Rainbow** app in the "More" group
- **Connection persistence** — wagmi stores the last connector in `localStorage`; on page reload `isReconnecting` is `true` for ~300 ms while it reconnects silently
- **ENS reverse lookup** — if the connected address has an ENS name it appears in the button and dropdown; falls back to truncated address on testnets
- **Wrong-network detection** — if the user is on any chain other than Sepolia or Arbitrum Sepolia, the button turns red and the dropdown shows a one-click switch button
- **Address copy** — copies checksummed address to clipboard
- **Explorer link** — opens the correct Etherscan-family block explorer for the connected chain via `getExplorerAddressUrl()`
- **Dark / light theme** — RainbowKit modal matches `next-themes` `resolvedTheme`, with brand cyan as the modal accent color

---

## Architecture notes

### Provider mount order

```
layout.tsx
└─ ThemeProvider (next-themes — must be outermost for RainbowKit theming)
   └─ Web3Provider
      ├─ WagmiProvider        (wagmi config + storage)
      ├─ QueryClientProvider  (TanStack Query)
      └─ RainbowKitProvider   (modal + theming)
```

`RainbowKitProvider` must be **inside** `QueryClientProvider` (it uses react-query internally)
and **inside** `WagmiProvider` (it reads from wagmi context).

### useWallet API

Every page and component that needs wallet state calls `useWallet()`:

```ts
const { address, isConnected, displayAddress, connect, disconnect, chainId } = useWallet();
```

`connect()` opens the RainbowKit modal. `disconnect()` calls wagmi's
`disconnect()` and clears the persisted connector from `localStorage`.

### Wallet persistence

`getDefaultConfig` from RainbowKit uses wagmi's `storage` option which defaults to
`createStorage({ storage: localStorage })`. The last-used connector is stored under
the key `wagmi.store`. On page load, wagmi silently re-connects; `isReconnecting`
is `true` during this window and the button shows a spinner.

---

## Contract calls — encrypted submission

Submitting a prediction requires encrypting it client-side with `@cofhe/sdk`
*before* calling `writeContract`. See `src/lib/contracts.ts`'s `useSubmitPrediction()`
hook for the full typed wrapper — usage looks like:

```ts
import { Encryptable } from "@cofhe/sdk";
import { useSubmitPrediction } from "@/lib/contracts";

const { submit, isPending, isConfirming, isSuccess } = useSubmitPrediction();

const priceInt = BigInt(Math.round(price * 1_000_000)); // 6-decimal fixed point
const [encryptedPrice] = await cofheClient
  .encryptInputs([Encryptable.uint64(priceInt)])
  .execute();

submit(roundId, encryptedPrice);
```

`encryptedPrice` is an `InEuint64` struct (`{ ctHash, securityZone, utype, signature }`),
not a raw plaintext value — never pass an unencrypted price into `submit()`.
