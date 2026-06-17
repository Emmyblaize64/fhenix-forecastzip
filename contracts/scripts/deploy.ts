import { ethers, network } from "hardhat";
import { writeFileSync, mkdirSync, existsSync } from "fs";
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
  const [deployer, oracle] = await ethers.getSigners();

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

  console.log("\n─── Copy to web/.env.local ─────────────────────");
  console.log(`NEXT_PUBLIC_ROUND_MANAGER_ADDRESS=${roundManagerAddr}`);
  console.log(`NEXT_PUBLIC_PREDICTION_VAULT_ADDRESS=${vaultAddr}`);
  console.log(`NEXT_PUBLIC_SCORER_ADDRESS=${scorerAddr}`);
  console.log(`NEXT_PUBLIC_SCORE_REGISTRY_ADDRESS=${registryAddr}`);
  console.log("────────────────────────────────────────────────");
}

main().catch((err) => { console.error(err); process.exit(1); });
