import { ethers, network } from "hardhat";
import { writeFileSync, readFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";

/**
 * Deploy script for Fhenix Forecast (CoFHE version).
 *
 * Supported networks (auto-configured by @cofhe/hardhat-plugin):
 *   hardhat       — local mock (mocks deployed automatically)
 *   eth-sepolia   — Ethereum Sepolia testnet
 *   arb-sepolia   — Arbitrum Sepolia testnet
 *   base-sepolia  — Base Sepolia testnet
 *
 * Usage:
 *   npx hardhat run scripts/deploy.ts --network hardhat
 *   npx hardhat run scripts/deploy.ts --network eth-sepolia
 *   npx hardhat run scripts/deploy.ts --network arb-sepolia
 */

async function main() {
  const signers = await ethers.getSigners();
  const deployer = signers[0];
  const oracle = signers[1] ?? deployer; // falls back to deployer when no separate oracle key is set

  console.log("═══════════════════════════════════════════════");
  console.log("  Fhenix Forecast — Contract Deployment");
  console.log("═══════════════════════════════════════════════");
  console.log(`  Network  : ${network.name}`);
  console.log(`  Deployer : ${deployer.address}`);
  console.log(`  Oracle   : ${oracle.address}`);
  console.log(`  Balance  : ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH\n`);

  // 1. ScoreRegistry
  process.stdout.write("Deploying ScoreRegistry…   ");
  const ScoreRegistry = await ethers.getContractFactory("ScoreRegistry");
  const registry = await ScoreRegistry.deploy(deployer.address);
  await registry.waitForDeployment();
  const registryAddr = await registry.getAddress();
  console.log(`✓  ${registryAddr}`);

  // 2. RoundManager
  process.stdout.write("Deploying RoundManager…    ");
  const RoundManager = await ethers.getContractFactory("RoundManager");
  const roundManager = await RoundManager.deploy(deployer.address);
  await roundManager.waitForDeployment();
  const roundManagerAddr = await roundManager.getAddress();
  console.log(`✓  ${roundManagerAddr}`);

  // 3. PredictionVault
  process.stdout.write("Deploying PredictionVault… ");
  const PredictionVault = await ethers.getContractFactory("PredictionVault");
  const vault = await PredictionVault.deploy(deployer.address, roundManagerAddr);
  await vault.waitForDeployment();
  const vaultAddr = await vault.getAddress();
  console.log(`✓  ${vaultAddr}`);

  // 4. Scorer
  process.stdout.write("Deploying Scorer…          ");
  const Scorer = await ethers.getContractFactory("Scorer");
  const scorer = await Scorer.deploy(deployer.address, roundManagerAddr, vaultAddr, registryAddr);
  await scorer.waitForDeployment();
  const scorerAddr = await scorer.getAddress();
  console.log(`✓  ${scorerAddr}`);

  // Wire
  console.log("\nWiring contracts…");
  let tx = await roundManager.setScorer(vaultAddr);
  await tx.wait();
  console.log("  RoundManager.setScorer(vault)        ✓");

  tx = await vault.setScorer(scorerAddr);
  await tx.wait();
  console.log("  PredictionVault.setScorer(scorer)    ✓");

  tx = await registry.setScorer(scorerAddr);
  await tx.wait();
  console.log("  ScoreRegistry.setScorer(scorer)      ✓");

  // Seed round on non-mainnet
  if (network.name !== "mainnet") {
    const now      = Math.floor(Date.now() / 1000);
    const deadline = now + 60 * 60 * 24;
    const unlock   = deadline + 3600;
    tx = await roundManager.createRound("ETH/USDC", deadline, unlock, oracle.address);
    const receipt = await tx.wait();
    console.log(`\n  Seed round #1 created — tx: ${receipt?.hash}`);
  }

  // Save deployment artefact
  const deployment = {
    network:    network.name,
    chainId:    (await ethers.provider.getNetwork()).chainId.toString(),
    deployer:   deployer.address,
    oracle:     oracle.address,
    deployedAt: new Date().toISOString(),
    contracts: {
      ScoreRegistry:   registryAddr,
      RoundManager:    roundManagerAddr,
      PredictionVault: vaultAddr,
      Scorer:          scorerAddr,
    },
  };

  const dir = join(__dirname, "../deployments");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const filename = join(dir, `${network.name}.json`);
  writeFileSync(filename, JSON.stringify(deployment, null, 2));
  console.log(`\n✓  Saved → deployments/${network.name}.json`);

  console.log("\n─── Contract addresses ──────────────────────────");
  console.log(`NEXT_PUBLIC_ROUND_MANAGER_ADDRESS=${roundManagerAddr}`);
  console.log(`NEXT_PUBLIC_PREDICTION_VAULT_ADDRESS=${vaultAddr}`);
  console.log(`NEXT_PUBLIC_SCORER_ADDRESS=${scorerAddr}`);
  console.log(`NEXT_PUBLIC_SCORE_REGISTRY_ADDRESS=${registryAddr}`);
  console.log("────────────────────────────────────────────────");

  // ─── Auto-write contract addresses to .env.local ──────────────────────────
  // Surgically updates only the four NEXT_PUBLIC contract address variables.
  // Never reads or writes private keys or any other existing variables.
  // Safe to fail — the deploy is already complete by this point.
  try {
    const envPath = join(__dirname, "../../.env.local");

    const addressMap: Record<string, string> = {
      NEXT_PUBLIC_ROUND_MANAGER_ADDRESS:    roundManagerAddr,
      NEXT_PUBLIC_PREDICTION_VAULT_ADDRESS: vaultAddr,
      NEXT_PUBLIC_SCORER_ADDRESS:           scorerAddr,
      NEXT_PUBLIC_SCORE_REGISTRY_ADDRESS:   registryAddr,
    };

    const keys = Object.keys(addressMap);
    const existing = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
    const lines = existing.length > 0 ? existing.split("\n") : [];
    const written = new Set<string>();

    // Replace matching lines in-place; leave all other lines untouched
    const updated = lines.map((line) => {
      const key = keys.find((k) => line.startsWith(k + "="));
      if (key) { written.add(key); return `${key}=${addressMap[key]}`; }
      return line;
    });

    // Append any keys not already present in the file
    for (const key of keys) {
      if (!written.has(key)) updated.push(`${key}=${addressMap[key]}`);
    }

    writeFileSync(envPath, updated.join("\n"));
    console.log("\n✓  Contract addresses written to .env.local");
    console.log("   Restart the 'Start application' workflow to pick them up.\n");
  } catch (err) {
    console.warn("\n⚠  Could not write .env.local — copy the addresses above manually.");
    console.warn(`   Reason: ${(err as Error).message}\n`);
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
