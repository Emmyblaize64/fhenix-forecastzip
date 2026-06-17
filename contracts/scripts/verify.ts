import { ethers, network } from "hardhat";
import { existsSync, readFileSync } from "fs";
import { join } from "path";

/**
 * Post-deployment verification.
 * Reads the deployment artefact and checks every wiring call succeeded.
 *
 * Usage:
 *   npx hardhat run scripts/verify.ts --network eth-sepolia
 */

async function main() {
  const deploymentFile = join(__dirname, `../deployments/${network.name}.json`);
  if (!existsSync(deploymentFile)) {
    throw new Error(`No deployment found for network "${network.name}". Run deploy.ts first.`);
  }

  const deployment = JSON.parse(readFileSync(deploymentFile, "utf8"));
  const { contracts } = deployment;

  console.log("═══════════════════════════════════════════════");
  console.log(`  Verifying deployment on ${network.name}`);
  console.log("═══════════════════════════════════════════════\n");

  // Attach
  const roundManager = await ethers.getContractAt("RoundManager",    contracts.RoundManager);
  const vault        = await ethers.getContractAt("PredictionVault", contracts.PredictionVault);
  const scorer       = await ethers.getContractAt("Scorer",          contracts.Scorer);
  const registry     = await ethers.getContractAt("ScoreRegistry",   contracts.ScoreRegistry);

  let ok = true;
  const check = (label: string, actual: string, expected: string) => {
    const pass = actual.toLowerCase() === expected.toLowerCase();
    console.log(`  ${pass ? "✓" : "✗"}  ${label}`);
    if (!pass) {
      console.log(`       expected: ${expected}`);
      console.log(`       got:      ${actual}`);
      ok = false;
    }
  };

  // RoundManager
  check("RoundManager.scorer == PredictionVault",
    await roundManager.scorer(),
    contracts.PredictionVault
  );

  // PredictionVault
  check("PredictionVault.scorer == Scorer",
    await vault.scorer(),
    contracts.Scorer
  );
  check("PredictionVault.roundManager == RoundManager",
    await vault.roundManager(),
    contracts.RoundManager
  );

  // Scorer
  check("Scorer.roundManager == RoundManager",
    await scorer.roundManager(),
    contracts.RoundManager
  );
  check("Scorer.vault == PredictionVault",
    await scorer.vault(),
    contracts.PredictionVault
  );
  check("Scorer.registry == ScoreRegistry",
    await scorer.registry(),
    contracts.ScoreRegistry
  );

  // ScoreRegistry
  check("ScoreRegistry.scorer == Scorer",
    await registry.scorer(),
    contracts.Scorer
  );

  if (ok) {
    console.log("\n✓  All wiring verified. Contracts are production-ready.\n");
  } else {
    console.log("\n✗  Some checks failed. Review the wiring steps in deploy.ts.\n");
    process.exit(1);
  }

  // Print round count
  const roundCount = await roundManager.roundCount();
  console.log(`  Rounds created : ${roundCount}`);
  console.log(`  Leaderboard size : ${await registry.leaderboardSize()}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
