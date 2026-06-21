# Fhenix Forecast

A decentralized prediction market platform using Fully Homomorphic Encryption (FHE) via the Fhenix CoFHE coprocessor. Users submit encrypted price predictions for crypto assets (e.g., ETH/USD) that stay sealed on-chain until a specified unlock date, then get decrypted and scored against the actual price to update a public leaderboard.

## Tech Stack

- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS, shadcn/ui
- **Web3**: wagmi + viem + RainbowKit for wallet connectivity
- **FHE**: @cofhe/sdk for client-side encryption and off-chain decryption
- **Smart Contracts**: Solidity 0.8.28, Hardhat, @fhenixprotocol/cofhe-contracts
- **Networks**: Ethereum Sepolia, Arbitrum Sepolia (testnets with CoFHE support)

## Project Structure

- `src/app/` — Next.js App Router pages (Home, Leaderboard, Submit, Profile)
- `src/lib/` — wagmi config, contract hooks, CoFHE helpers, utilities
- `src/components/` — UI components including Web3Provider, Navbar, prediction forms
- `src/hooks/` — Custom hooks for CoFHE client and countdown timers
- `contracts/` — Hardhat workspace with Solidity smart contracts

## Running the App

The app runs on port 5000. Start with `npm run dev`.

## Environment Variables

- `NEXT_PUBLIC_WC_PROJECT_ID` — WalletConnect Cloud project ID (set in userenv)
- `NEXT_PUBLIC_ROUND_MANAGER_ADDRESS` — Deployed RoundManager contract address
- `NEXT_PUBLIC_PREDICTION_VAULT_ADDRESS` — Deployed PredictionVault contract address
- `NEXT_PUBLIC_SCORER_ADDRESS` — Deployed Scorer contract address
- `NEXT_PUBLIC_SCORE_REGISTRY_ADDRESS` — Deployed ScoreRegistry contract address
- `ORACLE_PRIVATE_KEY` — Server-side oracle private key (never prefix with NEXT_PUBLIC_)
- `CRON_SECRET` — Secret for cron-based settlement API routes

## Deploying Contracts

**Required secret (Replit Secrets):**
- `DEPLOYER_PRIVATE_KEY` — the deployer wallet private key (funded on target testnet)

**Optional secret:**
- `ORACLE_PRIVATE_KEY` — a separate oracle wallet key. If not set, the deployer wallet acts as the oracle. This is fine for local testing and testnet deployments. Only set a dedicated oracle key for mainnet/production.

**Deploy to Ethereum Sepolia:**
```bash
cd contracts
printf 'y\n' | npx hardhat run scripts/deploy.ts --network eth-sepolia
```
The script prints all four contract addresses. Copy them into Replit Secrets as the `NEXT_PUBLIC_*` vars below.

**Deploy to Arbitrum Sepolia:**
```bash
cd contracts
printf 'y\n' | npx hardhat run scripts/deploy.ts --network arb-sepolia
```

## Smart Contract Operations

Rounds are operated via Hardhat tasks (from inside `contracts/`):
```bash
# Check round status
printf 'y\n' | npx hardhat oracle:status --round 1 --network eth-sepolia

# Submit oracle settlement price (deployer wallet = oracle when using single key)
printf 'y\n' | npx hardhat oracle:submit --round 1 --price 3500.00 --network eth-sepolia

# Phase A: allow all ciphertext decryptions on-chain
printf 'y\n' | npx hardhat oracle:allow --round 1 --network eth-sepolia

# Phase B: decrypt off-chain via Threshold Network + score on-chain
printf 'y\n' | npx hardhat oracle:score --round 1 --network eth-sepolia

# Finalise the round (mark Closed)
printf 'y\n' | npx hardhat oracle:finalise --round 1 --network eth-sepolia

# Or run all phases in one command:
printf 'y\n' | npx hardhat oracle:settle --round 1 --price 3500.00 --network eth-sepolia
```

> **Note:** `printf 'y\n' |` is required to auto-accept the Hardhat telemetry prompt.

## User Preferences

- Keep Web3 wallet authentication via RainbowKit (not Replit Auth) — this is a blockchain app
- Use legacy-peer-deps flag when installing npm packages due to React 19 peer dependency conflicts
