import hre from "hardhat";
import { Encryptable } from "@cofhe/sdk";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

/**
 * Seed script — creates demo rounds and submits encrypted predictions.
 *
 * Uses @cofhe/sdk via hre.cofhe.createClientWithBatteries(), which
 * auto-detects the mock environment when running on the hardhat network.
 *
 * Run AFTER deploy.ts:
 *   npx hardhat run scripts/seed.ts --network hardhat
 */

const DEPLOYMENT_FILE = join(__dirname, "../deployments/hardhat.json");

const PRICES = {
  ETH_PREDICTION: 3_200_000_000n,
  BTC_PREDICTION: 65_000_000_000n,
  SOL_PREDICTION:    180_000_000n,
};

async function main() {
  const { ethers, network } = hre;
  const signers = await ethers.getSigners();
  const [deployer, oracle, ...users] = signers;

  console.log("═══════════════════════════════════════════════");
  console.log("  Fhenix Forecast — Seed Script (CoFHE)");
  console.log("═══════════════════════════════════════════════");
  console.log(`  Network  : ${network.name}`);
  console.log(`  Deployer : ${deployer.address}\n`);

  if (!existsSync(DEPLOYMENT_FILE)) {
    throw new Error("No hardhat deployment found. Run deploy.ts first.");
  }

  const deployment = JSON.parse(readFileSync(DEPLOYMENT_FILE, "utf8"));

  const roundManager = await ethers.getContractAt(
    "RoundManager", deployment.contracts.RoundManager
  );
  const vault = await ethers.getContractAt(
    "PredictionVault", deployment.contracts.PredictionVault
  );

  // ── Create rounds ──────────────────────────────────────────
  const now     = Math.floor(Date.now() / 1000);
  const oneHour = 3600;
  const oneDay  = 86400;

  const rounds = [
    { asset: "ETH/USDC", deadline: now + oneDay,      unlock: now + oneDay + oneHour },
    { asset: "BTC/USDC", deadline: now + oneDay * 2,  unlock: now + oneDay * 2 + oneHour },
    { asset: "SOL/USDC", deadline: now + oneHour * 2, unlock: now + oneHour * 3 },
  ];

  console.log("Creating rounds…");
  const roundIds: number[] = [];
  for (const r of rounds) {
    const tx = await roundManager.createRound(r.asset, r.deadline, r.unlock, oracle.address);
    const receipt = await tx.wait();
    const event = receipt?.logs
      .map((l: any) => { try { return roundManager.interface.parseLog(l); } catch { return null; } })
      .find((e: any) => e?.name === "RoundCreated");
    const roundId = Number(event?.args.roundId ?? 0);
    roundIds.push(roundId);
    console.log(`  Round #${roundId} created — ${r.asset}`);
  }

  // ── Submit encrypted predictions ──────────────────────────
  console.log("\nSubmitting encrypted predictions…");

  const predictionPrices = [
    PRICES.ETH_PREDICTION,
    PRICES.BTC_PREDICTION,
    PRICES.SOL_PREDICTION,
  ];

  for (let ri = 0; ri < roundIds.length; ri++) {
    const roundId = roundIds[ri];
    const basePrice = predictionPrices[ri];

    for (let ui = 0; ui < Math.min(users.length, 5); ui++) {
      const user = users[ui];

      // Create a CoFHE client for this signer using the Hardhat plugin helper.
      // On the hardhat network, createClientWithBatteries detects mock contracts
      // and uses mock encryption — no real Threshold Network needed.
      const client = await (hre as any).cofhe.createClientWithBatteries(user);

      const variance = (basePrice * BigInt(ui * 2)) / 100n;
      const userPrice = basePrice + (ui % 2 === 0 ? variance : -variance);

      // @cofhe/sdk encrypt API — replaces fhenixjs FhenixClient.encrypt()
      const [encryptedPrice] = await client
        .encryptInputs([Encryptable.uint64(userPrice)])
        .execute();

      const tx = await vault.connect(user).submitPrediction(roundId, encryptedPrice);
      await tx.wait();
      console.log(
        `  Round #${roundId} — user[${ui}] submitted $${(Number(userPrice) / 1e6).toFixed(2)}`
      );
    }
  }

  console.log("\n✓ Seed complete.");
}

main().catch((err) => { console.error(err); process.exit(1); });
