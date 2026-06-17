# Fhenix Forecast

**Encrypted token price predictions on Fhenix CoFHE.**

Seal your price target with Fully Homomorphic Encryption. It stays hidden on-chain until the unlock date — then the market reveals the truth and the best analysts climb the leaderboard.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS + shadcn/ui |
| Icons | Lucide React |
| Dates | date-fns |
| Themes | next-themes |
| Wallet | wagmi v2 + viem + RainbowKit |
| FHE | @cofhe/sdk + @fhenixprotocol/cofhe-contracts |
| Chain | Ethereum Sepolia / Arbitrum Sepolia (CoFHE coprocessor model) |

---

## Project Structure

```
src/
├── app/
│   ├── page.tsx              # Home — hero, active rounds, top analysts
│   ├── leaderboard/
│   │   ├── page.tsx          # Full leaderboard with period toggle
│   │   └── loading.tsx       # Route-level loading skeleton
│   ├── submit/
│   │   ├── page.tsx          # Submit encrypted prediction
│   │   └── loading.tsx
│   ├── profile/
│   │   ├── page.tsx          # User profile + prediction history
│   │   └── loading.tsx
│   ├── layout.tsx            # Root layout with Navbar/Footer/Providers
│   ├── error.tsx             # Global error boundary
│   ├── not-found.tsx         # 404 page
│   └── globals.css           # Design tokens, dark mode variables
│
├── components/
│   ├── layout/
│   │   ├── Logo.tsx                 # Brand mark + wordmark, single source of truth
│   │   ├── Navbar.tsx                # Sticky responsive navbar
│   │   ├── Footer.tsx                # Site footer
│   │   ├── WalletConnectButton.tsx   # Real wallet connect/disconnect via wagmi
│   │   ├── Web3Provider.tsx          # WagmiProvider + QueryClientProvider + RainbowKitProvider
│   │   └── ThemeProvider.tsx         # next-themes + Web3Provider
│   ├── home/
│   │   └── HomeSections.tsx          # Hero, stats, active rounds, top analysts
│   ├── leaderboard/
│   │   └── LeaderboardTable.tsx      # Sortable, paginated leaderboard
│   ├── predictions/
│   │   ├── PredictionCard.tsx        # Round card with countdown
│   │   └── SubmitPredictionForm.tsx  # FHE submission form with state machine
│   ├── profile/
│   │   └── UserStats.tsx             # Stats grid, accuracy meter, streak
│   └── ui/                           # shadcn/ui primitives
│       ├── avatar.tsx
│       ├── badge.tsx
│       ├── button.tsx
│       ├── card.tsx
│       ├── input.tsx
│       ├── label.tsx
│       ├── progress.tsx
│       ├── select.tsx
│       ├── separator.tsx
│       ├── skeleton.tsx
│       ├── tabs.tsx
│       ├── toast.tsx
│       └── toaster.tsx
│
├── data/
│   └── mock.ts               # All mock data: rounds, users, leaderboard, history
│
├── hooks/
│   ├── useWallet.tsx          # Thin wagmi adapter (address, connect, disconnect)
│   └── useCountdown.ts        # Live countdown timer hook
│
├── lib/
│   ├── utils.ts               # cn(), formatters, scoring helpers, etc.
│   ├── wagmi.ts                # Sepolia/Arbitrum Sepolia chain config + wagmiConfig
│   └── contracts.ts            # All read/write hooks for the 4 deployed contracts
│
└── types/
    └── index.ts                # All shared TypeScript interfaces
```

Smart contracts, deployment scripts, and Hardhat tests live in a separate
workspace at `contracts/` — see `contracts/CONTRACTS.md` for that side.

---

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Copy environment file
cp .env.local.example .env.local

# 3. Fill in NEXT_PUBLIC_WC_PROJECT_ID and the four contract addresses
#    (see contracts/CONTRACTS.md for how to deploy and get addresses)

# 4. Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Pages

### `/` — Home
Hero section with FHE pitch, platform stats, active round cards, and top analysts preview.

### `/leaderboard`
Full ranked table with weekly / monthly / all-time period toggle. Sortable by points, streak, accuracy. Recently closed rounds shown below.

### `/submit`
The core interaction. Select an open round, enter a price target, and watch it get FHE-encrypted client-side via `@cofhe/sdk` before being submitted on-chain.

### `/profile`
User profile with stats sidebar (rank, points, accuracy meter, streak display), and full prediction history table.

---

## Design System

- **Dark mode by default** (`defaultTheme="dark"`)
- **Navy + cyan brand palette** — navy `#00263D` background, cyan `#05E7DB` accent, sampled directly from the Fhenix Forecast logo mark
- **Locked red** (`#e05235`) for sealed/hidden state
- **Unlocked cyan** (`#05e7db`) for revealed/open state — shares the brand accent
- **JetBrains Mono** for all data, addresses, numbers
- CSS custom properties for all color tokens, fully dark-mode aware

---

## Wallet & Chain Integration

The app uses real wallet connectivity, not a mock:

- **wagmi v2 + viem + RainbowKit** for connect/disconnect, network switching, and ENS lookups
- **Supported networks**: Ethereum Sepolia and Arbitrum Sepolia — the two CoFHE-enabled testnets
- See `WALLET_INTEGRATION.md` for the full wiring breakdown and architecture notes

---

## FHE Encryption Flow

Predictions are encrypted client-side before they ever leave the browser:

```ts
import { Encryptable } from "@cofhe/sdk";

const priceInt = BigInt(Math.round(price * 1_000_000)); // 6-decimal fixed point
const [encryptedPrice] = await client
  .encryptInputs([Encryptable.uint64(priceInt)])
  .execute();

submit(roundId, encryptedPrice); // useSubmitPrediction() from src/lib/contracts.ts
```

Reveal/scoring is a separate, operator-only two-phase flow (not triggered by
end users): `Scorer.allowBatch()` marks ciphertexts publicly decryptable, then
an off-chain keeper calls `client.decryptForTx(ctHash).withoutPermit().execute()`
and submits the result to `Scorer.scoreBatch()`, which verifies the Threshold
Network signature on-chain via `FHE.publishDecryptResult()` before scoring.

See `contracts/CONTRACTS.md` for the complete architecture, including the
`RoundManager.sol`, `PredictionVault.sol`, `Scorer.sol`, and `ScoreRegistry.sol`
contract designs.

Key CoFHE primitives used:
- `euint64` — encrypted uint64 for price storage
- `InEuint64` — memory struct for client-encrypted input values
- `FHE.asEuint64()` — converts a verified input into a stored ciphertext handle
- `FHE.allowPublic()` / `FHE.allowThis()` / `FHE.allowSender()` — ACL grants
- `FHE.publishDecryptResult()` — verifies and stores an off-chain decryption result on-chain
