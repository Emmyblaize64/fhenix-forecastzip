# Fhenix Forecast — Smart Contract System

Complete guide for compiling, testing, deploying, and operating the Fhenix CoFHE contract system.

---

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                          Fhenix Forecast                          │
│                                                                  │
│   User                                                           │
│    │  submitPrediction(roundId, InEuint64)                        │
│    ▼                                                             │
│  PredictionVault ──────────────────────────────────────────────  │
│    │  Stores FHE ciphertext (euint64 handle)                       │
│    │  FHE.allowThis() + FHE.allowSender()                          │
│    │  incrementParticipant(roundId) ──► RoundManager             │
│    │                                       │ createRound()       │
│    │                                       │ lockRound()         │
│    │                        oracle ──────► │ submitResult()      │
│    │                                       │  → RoundStatus.Revealing│
│    │                                                              │
│    │  allowDecrypt(roundId, user)                                 │
│    │  └─ FHE.allowPublic(ctHash) ──► off-chain Threshold Network  │
│    │                                                              │
│    │  scoreReveal(roundId, user, plaintext, signature)             │
│    │  └─ FHE.publishDecryptResult() — verifies signature on-chain │
│    │                                                              │
│    ▼                                                             │
│  Scorer                                                          │
│    │  allowBatch()  — Phase A: mark ciphertexts publicly decryptable│
│    │  scoreBatch()  — Phase B: verify + ScoringLib.totalPoints()  │
│    │                                                              │
│    ▼                                                             │
│  ScoreRegistry                                                   │
│    │  profiles[user].totalPoints += points                       │
│    │  _leaderboard[] maintained sorted                           │
│    │                                                              │
│    ▼                                                             │
│  Frontend (wagmi hooks in src/lib/contracts.ts)                 │
└──────────────────────────────────────────────────────────────────┘
```

### Contract roles

| Contract | Role | Key authority |
|---|---|---|
| `RoundManager` | Round lifecycle | Owner creates rounds, oracle posts prices |
| `PredictionVault` | FHE ciphertext storage + two-phase reveal | Users submit, Scorer drives allowDecrypt/scoreReveal |
| `Scorer` | Post-unlock scoring orchestrator | Owner triggers allowBatch/scoreBatch |
| `ScoreRegistry` | Persistent user profiles + leaderboard | Scorer writes, anyone reads |
| `ScoringLib` | Pure scoring math (library) | No authority |
| `IFhenixForecast` | Shared interface — enums, structs, events, errors | N/A (interface) |

### Wiring map

```
RoundManager.scorer      → PredictionVault  (incrementParticipant)
PredictionVault.scorer   → Scorer           (allowDecrypt / scoreReveal)
ScoreRegistry.scorer     → Scorer           (recordScore)
Scorer.roundManager      → RoundManager
Scorer.vault             → PredictionVault
Scorer.registry          → ScoreRegistry
```

---

## CoFHE decryption model

Fhenix's CoFHE architecture does **not** support synchronous on-chain decryption
(`FHE.decrypt()` from the older fhenixjs-based stack has been removed). Decryption
is always a two-phase, off-chain-mediated flow:

1. **`FHE.allowPublic(ctHash)`** — on-chain, marks a ciphertext as publicly decryptable
2. **`client.decryptForTx(ctHash).withoutPermit().execute()`** — off-chain, via the
   Fhenix Threshold Network; returns `{ decryptedValue, signature }`
3. **`FHE.publishDecryptResult(ctHash, plaintext, signature)`** — on-chain, verifies
   the Threshold Network's ECDSA signature before accepting the plaintext

`PredictionVault.allowDecrypt()` wraps step 1, and `PredictionVault.scoreReveal()`
wraps step 3. `Scorer.allowBatch()` / `Scorer.scoreBatch()` drive both across many
participants at once.

---

## Price encoding

All prices are `uint64` with **6 decimal places**:

| USD price | uint64 value |
|---|---|
| $1.00 | `1_000_000` |
| $3,000.50 | `3_000_500_000` |
| $65,000.00 | `65_000_000_000` |
| $0.000001 | `1` |

**Frontend conversion:**
```ts
import { Encryptable } from "@cofhe/sdk";

const priceInt = BigInt(Math.round(parseFloat(priceStr) * 1_000_000));
const [encryptedPrice] = await client
  .encryptInputs([Encryptable.uint64(priceInt)])
  .execute();
```

---

## Scoring tiers

| Tier | Error | Base points |
|---|---|---|
| Exact | ≤ 1% | 100 |
| Sharp | ≤ 5% | 80 |
| Close | ≤ 10% | 60 |
| Near | ≤ 20% | 30 |
| Miss | > 20% | 0 |

**Streak multipliers** (applied to base points):

| Streak | Multiplier |
|---|---|
| < 3 | 1.0× |
| 3–4 | 1.25× |
| ≥ 5 | 1.5× |

Streak only increments when base points ≥ 60 (Close tier or better).

---

## Setup

```bash
cd contracts
cp .env.example .env
npm install
```

Fill in `.env`:
```env
DEPLOYER_PRIVATE_KEY=0x...
ORACLE_PRIVATE_KEY=0x...
```

---

## Compile

```bash
npm run compile
```

This generates:
- `artifacts/` — compiled bytecode + ABI JSON
- `typechain-types/` — TypeScript bindings

---

## Test

### Unit tests (standard Hardhat — no FHE node needed)

Tests all pure logic: scoring math, round lifecycle, leaderboard ordering, access control.

```bash
npm test
```

Expected output:
```
  ScoringLib
    errorBps()
      ✓ returns 0 when predicted equals actual
      ... (28 tests)

  RoundManager
    createRound()
      ✓ creates a round and emits RoundCreated
      ... (18 tests)

  ScoreRegistry
    recordScore()
      ✓ initialises a new user profile on first record
      ... (16 tests)

  Scorer
    allowBatch() / scoreBatch()
      ✓ calls allowDecrypt for each participant and emits AllowBatchDone
      ... (16 tests)

  74 passing
```

### Gas report

```bash
REPORT_GAS=true npm test
```

Key operations to watch:
- `submitPrediction`: ~180,000 gas (FHE input verify + ACL grants + storage)
- `allowBatch` per participant: ~60,000–90,000 gas (`FHE.allowPublic`)
- `scoreBatch` per participant: ~120,000–250,000 gas (`FHE.publishDecryptResult` + scoring)
- `recordScore` + leaderboard update: ~80,000 gas

### FHE-specific tests (CoFHE mock contracts)

```bash
npm run test:fhe
```

This runs against the standard `hardhat` network — `@cofhe/hardhat-plugin`
auto-deploys mock CoFHE contracts so no external Threshold Network connection
is required for local testing. `hre.cofhe.createClientWithBatteries(signer)`
detects the mock environment automatically.

### Test coverage

```bash
npm run test:coverage
```

---

## Deploy

### Local development

```bash
npm run deploy:local
npm run seed
```

`deploy:local` runs against the standard `hardhat` in-process network with
CoFHE mock contracts auto-deployed by the plugin — no external node required.

### Ethereum Sepolia / Arbitrum Sepolia

1. **Fund your deployer wallet** with Sepolia or Arbitrum Sepolia testnet ETH
   from any public faucet (e.g. the Alchemy or Infura Sepolia faucets)

2. **Set your private keys and RPC URLs** in `.env`:
```env
DEPLOYER_PRIVATE_KEY=0x...
ORACLE_PRIVATE_KEY=0x...
SEPOLIA_RPC_URL=https://your-rpc-provider/...
ARBITRUM_SEPOLIA_RPC_URL=https://your-rpc-provider/...
```

3. **Deploy:**
```bash
npm run deploy:sepolia   # Ethereum Sepolia
npm run deploy:arb       # Arbitrum Sepolia
```

4. **Verify wiring:**
```bash
npm run verify:sepolia
```

5. **Copy addresses to web `.env.local`** (all four are required):
```env
NEXT_PUBLIC_ROUND_MANAGER_ADDRESS=0x...
NEXT_PUBLIC_PREDICTION_VAULT_ADDRESS=0x...
NEXT_PUBLIC_SCORER_ADDRESS=0x...
NEXT_PUBLIC_SCORE_REGISTRY_ADDRESS=0x...
```

---

## Operating a round

### 1 — Create a round (owner)

```bash
npx hardhat oracle:status --round 1 --network eth-sepolia
```

Rounds are created via `RoundManager.createRound(assetSymbol, submissionDeadline, unlockTimestamp, oracle)` —
typically called from `scripts/seed.ts` for local testing or a future admin UI for production.

### 2 — Users submit predictions (frontend)

Users call `PredictionVault.submitPrediction(roundId, encryptedPrice)`.
The encrypted price is produced client-side via `@cofhe/sdk`:

```ts
import { Encryptable } from "@cofhe/sdk";

const priceInt = BigInt(Math.round(price * 1_000_000));
const [encrypted] = await client.encryptInputs([Encryptable.uint64(priceInt)]).execute();
submit(roundId, encrypted); // useSubmitPrediction() from src/lib/contracts.ts
```

### 3 — Submission deadline passes

Round status auto-enforces via `isRoundOpen()` returning false.
Optionally call `lockRound()` to make it explicit.

### 4 — Unlock timestamp passes — oracle settles

```bash
npx hardhat oracle:submit --round 1 --price 3150.00 --network eth-sepolia
```

Transitions the round to `RoundStatus.Revealing`.

### 5 — Allow public decryption (Phase A)

```bash
npx hardhat oracle:allow --round 1 --network eth-sepolia
```

Calls `Scorer.allowBatch()`, which calls `FHE.allowPublic()` on each
participant's ciphertext, in batches of up to `MAX_ALLOW_BATCH` (50).

### 6 — Decrypt off-chain + score (Phase B)

```bash
npx hardhat oracle:score --round 1 --network eth-sepolia
```

For each allowed ciphertext, this decrypts off-chain via
`client.decryptForTx(ctHash).withoutPermit().execute()`, then submits the
plaintext + Threshold Network signature to `Scorer.scoreBatch()` in batches
of up to `MAX_SCORE_BATCH` (20). `scoreBatch()` verifies each signature via
`FHE.publishDecryptResult()` before scoring with `ScoringLib`.

### 7 — Finalise

```bash
npx hardhat oracle:finalise --round 1 --network eth-sepolia
```

### One-command settle (steps 4–7)

```bash
npx hardhat oracle:settle --round 1 --price 3150.00 --network eth-sepolia
```

---

## Security notes

### FHE ACL grants

Every ciphertext in `PredictionVault` has exactly three ACL grants at submission time:
1. `msg.sender` (the predictor) — via `FHE.allowSender()`
2. `address(this)` (the vault) — via `FHE.allowThis()`, required to pass the handle through `allowDecrypt`/`scoreReveal`
3. Public, but **only after** the oracle posts a price and `allowDecrypt()` is called — via `FHE.allowPublic()`

No party can decrypt a prediction before the round reaches `Revealing` status.
Even the contract owner cannot read predictions early.

### Oracle trust

The MVP uses a single oracle wallet (`ORACLE_PRIVATE_KEY`). For production:
- Replace with Chainlink Functions or Pyth on-demand pulls
- Use a Gnosis Safe multi-sig as the oracle address
- Add a dispute window between `submitResult` and `allowBatch`

### Gas limits for the two-phase reveal

`FHE.publishDecryptResult()` (Phase B, inside `scoreBatch`) is the most
expensive operation — roughly 120,000–250,000 gas per participant including
signature verification and scoring. With `MAX_SCORE_BATCH = 20` and typical
Sepolia/Arbitrum Sepolia block gas limits:
- Safe throughput: ~20–40 participants per `scoreBatch` transaction
- For 500 participants: roughly 13–25 `scoreBatch` transactions

Adjust `MAX_ALLOW_BATCH` / `MAX_SCORE_BATCH` in `Scorer.sol` based on observed
gas costs on your target network.

### Reentrancy

`submitPrediction`, `submitResult`, `allowBatch`, `scoreBatch`, and
`finaliseRound` all use OpenZeppelin's `nonReentrant`. The vault → roundManager
call in `submitPrediction`, and the scorer → vault calls in `allowBatch`/`scoreBatch`,
are the only cross-contract calls in write paths.

### Ownership

All four contracts use OpenZeppelin's `Ownable2Step`:
- Ownership transfers require acceptance from the new owner
- Prevents accidental renouncement to zero address

---

## File map

```
contracts/
├── contracts/
│   ├── interfaces/
│   │   └── IFhenixForecast.sol      # Shared enums, structs, events, errors
│   ├── libraries/
│   │   └── ScoringLib.sol           # Pure scoring math
│   ├── mocks/
│   │   └── MockPredictionVaultCoFHE.sol  # Test double — bypasses real FHE calls
│   ├── RoundManager.sol             # Round lifecycle
│   ├── PredictionVault.sol          # FHE ciphertext storage + two-phase reveal
│   ├── Scorer.sol                   # allowBatch / scoreBatch orchestrator
│   └── ScoreRegistry.sol            # User profiles + leaderboard
├── scripts/
│   ├── deploy.ts                    # Deploy + wire all contracts
│   ├── seed.ts                      # Create demo data (local only)
│   ├── settle.ts                    # Settle a round end-to-end (scripted, no CLI)
│   └── verify.ts                    # Check on-chain wiring
├── tasks/
│   └── oracle.ts                    # CLI tasks: status, submit, allow, score, finalise, settle
├── test/
│   ├── ScoringLib.test.ts           # Pure math unit tests
│   ├── RoundManager.test.ts         # Lifecycle + access control tests
│   ├── ScoreRegistry.test.ts        # Profile + leaderboard tests
│   ├── Scorer.test.ts               # allowBatch/scoreBatch integration tests (mock vault)
│   └── fhe/
│       └── PredictionVault.fhe.test.ts  # CoFHE encrypt/decrypt/ACL tests
├── src/
│   └── abis/
│       └── index.ts                 # ABI definitions for frontend import
├── deployments/                     # JSON deployment artefacts (git-ignored)
├── hardhat.config.ts
├── tsconfig.json
├── package.json
└── .env.example
```
