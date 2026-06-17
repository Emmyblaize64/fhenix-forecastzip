import hre from "hardhat";
import { Encryptable, FheTypes } from "@cofhe/sdk";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

/**
 * Settle script — CoFHE two-phase decryption version.
 *
 * Steps:
 *   1. Oracle posts settlement price → RoundStatus.Revealing
 *   2. Scorer.allowBatch()          → FHE.allowPublic() per participant
 *   3. Off-chain: client.decryptForTx() per participant
 *   4. Scorer.scoreBatch()          → FHE.publishDecryptResult() + scoring
 *   5. Scorer.finaliseRound()       → RoundStatus.Closed
 *
 * Usage:
 *   ROUND_ID=1 ACTUAL_PRICE=3150000000 npx hardhat run scripts/settle.ts --network hardhat
 */

const NETWORK = hre.network.name;
const DEPLOYMENT_FILE = join(__dirname, `../deployments/${NETWORK}.json`);

async function main() {
  const roundId     = Number(process.env.ROUND_ID     ?? 1);
  const actualPrice = BigInt(process.env.ACTUAL_PRICE ?? 3_150_000_000);

  console.log(`Settling round #${roundId} — actual price $${Number(actualPrice) / 1e6}`);

  if (!existsSync(DEPLOYMENT_FILE)) {
    throw new Error(`No deployment for network "${NETWORK}". Run deploy.ts first.`);
  }

  const deployment = JSON.parse(readFileSync(DEPLOYMENT_FILE, "utf8"));
  const { ethers } = hre;
  const [deployer, oracle] = await ethers.getSigners();

  const roundManager = await ethers.getContractAt("RoundManager",    deployment.contracts.RoundManager);
  const vault        = await ethers.getContractAt("PredictionVault", deployment.contracts.PredictionVault);
  const scorer       = await ethers.getContractAt("Scorer",          deployment.contracts.Scorer);

  // ── 1. Oracle posts result ────────────────────────────────
  console.log("\nStep 1: Oracle submits result…");
  let tx = await roundManager.connect(oracle).submitResult(roundId, actualPrice);
  await tx.wait();
  console.log("  ✓ RoundStatus → Revealing");

  // ── 2. Allow public decryption ───────────────────────────
  const participants = await vault.getParticipants(roundId);
  console.log(`\nStep 2: allowBatch for ${participants.length} participants…`);
  const MAX_ALLOW = 50;
  for (let i = 0; i < participants.length; i += MAX_ALLOW) {
    const batch = participants.slice(i, i + MAX_ALLOW);
    tx = await scorer.connect(deployer).allowBatch(roundId, batch);
    const receipt = await tx.wait();
    console.log(`  Batch [${i}..${i + batch.length}] — gas: ${receipt?.gasUsed}`);
  }

  // ── 3. Collect ctHash values from events ─────────────────
  console.log("\nStep 3: Reading ctHash values from PredictionDecryptAllowed events…");
  const filter = vault.filters.PredictionDecryptAllowed(roundId);
  const events = await vault.queryFilter(filter);

  interface Reveal { user: string; ctHash: bigint }
  const reveals: Reveal[] = events.map((e: any) => ({
    user:   e.args.user,
    ctHash: e.args.ctHash,
  }));
  console.log(`  Found ${reveals.length} ctHash values`);

  // ── 4. Off-chain decrypt + score ──────────────────────────
  console.log("\nStep 4: Decrypt off-chain + scoreBatch…");
  const MAX_SCORE = 20;

  // Build one client for the deployer to decrypt (anyone can, since allowPublic)
  const client = await (hre as any).cofhe.createClientWithBatteries(deployer);

  for (let i = 0; i < reveals.length; i += MAX_SCORE) {
    const batch = reveals.slice(i, i + MAX_SCORE);

    // Decrypt each ctHash off-chain
    const revealInputs = await Promise.all(
      batch.map(async ({ user, ctHash }) => {
        const result = await client
          .decryptForTx(ctHash)
          .withoutPermit()
          .execute();
        return {
          user,
          plaintext:  result.decryptedValue,
          signature:  result.signature,
        };
      })
    );

    // Submit on-chain with Threshold Network signatures
    tx = await scorer.connect(deployer).scoreBatch(roundId, revealInputs);
    const receipt = await tx.wait();
    console.log(`  ScoreBatch [${i}..${i + batch.length}] — gas: ${receipt?.gasUsed}`);
  }

  // ── 5. Finalise ───────────────────────────────────────────
  console.log("\nStep 5: Finalising round…");
  tx = await scorer.connect(deployer).finaliseRound(roundId);
  await tx.wait();
  console.log("  ✓ RoundStatus → Closed");

  // ── Print leaderboard ─────────────────────────────────────
  const registry = await ethers.getContractAt("ScoreRegistry", deployment.contracts.ScoreRegistry);
  const entries  = await registry.getLeaderboard(0, 10);
  console.log("\n─── Leaderboard (top 10) ───────────────────────");
  entries.forEach((e: { rank: bigint; wallet: string; totalPoints: bigint; currentStreak: bigint }) => {
    console.log(`  #${e.rank}  ${e.wallet.slice(0, 10)}…  ${e.totalPoints} pts  streak: ${e.currentStreak}`);
  });
}

main().catch((err) => { console.error(err); process.exit(1); });
