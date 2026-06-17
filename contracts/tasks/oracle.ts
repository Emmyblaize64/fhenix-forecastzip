import { task, types } from "hardhat/config";
import { existsSync, readFileSync } from "fs";
import { join } from "path";

/**
 * Oracle CLI tasks for Fhenix Forecast (CoFHE version).
 *
 * CoFHE decryption is two-phase — no longer a single scoreRound() call:
 *   Phase A: oracle:allow  → FHE.allowPublic() per participant (Scorer.allowBatch)
 *   Phase B: oracle:score  → off-chain decryptForTx + Scorer.scoreBatch per batch
 *
 * Supported networks (auto-configured by @cofhe/hardhat-plugin):
 *   hardhat / eth-sepolia / arb-sepolia / base-sepolia
 *
 * Usage:
 *   npx hardhat oracle:status   --round 1 --network eth-sepolia
 *   npx hardhat oracle:submit   --round 1 --price 3150.00 --network eth-sepolia
 *   npx hardhat oracle:allow    --round 1 --network eth-sepolia
 *   npx hardhat oracle:score    --round 1 --network eth-sepolia
 *   npx hardhat oracle:finalise --round 1 --network eth-sepolia
 *   npx hardhat oracle:settle   --round 1 --price 3150.00 --network eth-sepolia
 */

function loadDeployment(networkName: string) {
  const file = join(__dirname, `../deployments/${networkName}.json`);
  if (!existsSync(file)) {
    throw new Error(`No deployment found for "${networkName}". Run deploy.ts first.`);
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

// ─── oracle:status ────────────────────────────────────────────

task("oracle:status", "Print the current status of a round")
  .addParam("round", "Round ID", undefined, types.int)
  .setAction(async ({ round }, hre) => {
    const { ethers, network } = hre;
    const deployment = loadDeployment(network.name);

    const roundManager = await ethers.getContractAt("RoundManager", deployment.contracts.RoundManager);
    const scorer       = await ethers.getContractAt("Scorer",       deployment.contracts.Scorer);

    const r = await roundManager.getRound(round);
    const statusLabels = ["Open", "Locked", "Revealing", "Scoring", "Closed"];

    console.log(`\n─── Round #${round} ─────────────────────────────────────`);
    console.log(`  Asset        : ${r.assetSymbol}`);
    console.log(`  Status       : ${statusLabels[Number(r.status)]}`);
    console.log(`  Deadline     : ${new Date(Number(r.submissionDeadline) * 1000).toISOString()}`);
    console.log(`  Unlock       : ${new Date(Number(r.unlockTimestamp) * 1000).toISOString()}`);
    console.log(`  Oracle       : ${r.oracle}`);
    console.log(`  Price        : ${r.actualPrice > 0n ? "$" + (Number(r.actualPrice) / 1e6).toFixed(6) : "not set"}`);
    console.log(`  Participants : ${r.participantCount}`);
    console.log(`  Allowed      : ${await scorer.allowedCount(round)} / ${r.participantCount}`);
    console.log(`  Scored       : ${await scorer.scoredCount(round)} / ${r.participantCount}`);
    console.log(`  Winner       : ${await scorer.roundWinner(round)}`);
    console.log("");
  });

// ─── oracle:submit ────────────────────────────────────────────

task("oracle:submit", "Submit settlement price (oracle wallet) -> RoundStatus.Revealing")
  .addParam("round", "Round ID", undefined, types.int)
  .addParam("price", "Settlement price in USD (e.g. 3150.00)", undefined, types.string)
  .setAction(async ({ round, price }, hre) => {
    const { ethers, network } = hre;
    const [, oracle] = await ethers.getSigners();
    const deployment = loadDeployment(network.name);

    const roundManager = await ethers.getContractAt("RoundManager", deployment.contracts.RoundManager);

    const priceFixed = BigInt(Math.round(parseFloat(price) * 1_000_000));
    console.log(`Submitting result for round #${round}: $${price} (${priceFixed} raw)`);
    console.log(`Oracle: ${oracle.address}`);

    const tx = await roundManager.connect(oracle).submitResult(round, priceFixed);
    const receipt = await tx.wait();
    console.log(`✓ tx: ${receipt?.hash}  RoundStatus -> Revealing`);
  });

// ─── oracle:allow ─────────────────────────────────────────────

task("oracle:allow", "Phase A: FHE.allowPublic on all participant ciphertexts")
  .addParam("round", "Round ID", undefined, types.int)
  .addOptionalParam("batch", "Participants per tx", 50, types.int)
  .setAction(async ({ round, batch: batchSize }, hre) => {
    const { ethers, network } = hre;
    const [deployer] = await ethers.getSigners();
    const deployment = loadDeployment(network.name);

    const vault  = await ethers.getContractAt("PredictionVault", deployment.contracts.PredictionVault);
    const scorer = await ethers.getContractAt("Scorer",          deployment.contracts.Scorer);

    const participants   = await vault.getParticipants(round);
    const alreadyAllowed = Number(await scorer.allowedCount(round));
    const remaining      = participants.slice(alreadyAllowed);

    if (remaining.length === 0) {
      console.log("All ciphertexts already allowed for decryption.");
      return;
    }

    console.log(`Calling allowBatch for ${remaining.length} participants (batches of ${batchSize})...`);

    for (let i = 0; i < remaining.length; i += batchSize) {
      const batch = remaining.slice(i, i + batchSize);
      const tx = await scorer.connect(deployer).allowBatch(round, batch);
      const receipt = await tx.wait();
      console.log(
        `  Batch [${alreadyAllowed + i}..${alreadyAllowed + i + batch.length}]` +
        `  gas: ${receipt?.gasUsed.toLocaleString()}  tx: ${receipt?.hash}`
      );
    }

    console.log(`✓ FHE.allowPublic applied to all. Off-chain keepers may now decryptForTx.`);
  });

// ─── oracle:score ─────────────────────────────────────────────

task("oracle:score", "Phase B: decrypt off-chain via Threshold Network + scoreBatch on-chain")
  .addParam("round", "Round ID", undefined, types.int)
  .addOptionalParam("batch", "Reveals per scoreBatch tx", 20, types.int)
  .setAction(async ({ round, batch: batchSize }, hre) => {
    const { ethers, network } = hre;
    const [deployer] = await ethers.getSigners();
    const deployment = loadDeployment(network.name);

    const vault  = await ethers.getContractAt("PredictionVault", deployment.contracts.PredictionVault);
    const scorer = await ethers.getContractAt("Scorer",          deployment.contracts.Scorer);

    // Read ctHash values emitted by allowDecrypt
    const filter        = vault.filters.PredictionDecryptAllowed(round);
    const events        = await vault.queryFilter(filter);
    const alreadyScored = Number(await scorer.scoredCount(round));
    const pending       = events.slice(alreadyScored);

    if (pending.length === 0) {
      console.log("All participants already scored.");
      return;
    }

    console.log(`Decrypting + scoring ${pending.length} predictions (batches of ${batchSize})...`);

    // createClientWithBatteries auto-detects hardhat mock vs live testnet
    const client = await (hre as any).cofhe.createClientWithBatteries(deployer);

    for (let i = 0; i < pending.length; i += batchSize) {
      const batch = pending.slice(i, i + batchSize);

      // Step 1: Off-chain decryption — Threshold Network returns plaintext + ECDSA signature
      const revealInputs = await Promise.all(
        batch.map(async (e: any) => {
          const result = await client
            .decryptForTx(e.args.ctHash)
            .withoutPermit()
            .execute();
          return {
            user:      e.args.user,
            plaintext: result.decryptedValue,
            signature: result.signature,
          };
        })
      );

      // Step 2: On-chain — FHE.publishDecryptResult verifies sig + scoring
      const tx = await scorer.connect(deployer).scoreBatch(round, revealInputs);
      const receipt = await tx.wait();
      console.log(
        `  ScoreBatch [${alreadyScored + i}..${alreadyScored + i + batch.length}]` +
        `  gas: ${receipt?.gasUsed.toLocaleString()}  tx: ${receipt?.hash}`
      );
    }

    console.log(`✓ All participants scored. Run oracle:finalise to close the round.`);
  });

// ─── oracle:finalise ──────────────────────────────────────────

task("oracle:finalise", "Mark a fully-scored round as Closed")
  .addParam("round", "Round ID", undefined, types.int)
  .setAction(async ({ round }, hre) => {
    const { ethers, network } = hre;
    const [deployer] = await ethers.getSigners();
    const deployment = loadDeployment(network.name);

    const scorer = await ethers.getContractAt("Scorer", deployment.contracts.Scorer);
    const tx     = await scorer.connect(deployer).finaliseRound(round);
    const receipt = await tx.wait();
    console.log(`✓ Round #${round} finalised — tx: ${receipt?.hash}`);
  });

// ─── oracle:settle ────────────────────────────────────────────

task("oracle:settle", "Full end-to-end settle: submit + allow + score + finalise + status")
  .addParam("round",  "Round ID",       undefined, types.int)
  .addParam("price",  "Price in USD",   undefined, types.string)
  .addOptionalParam("allowBatch", "Allow batch size", 50, types.int)
  .addOptionalParam("scoreBatch", "Score batch size", 20, types.int)
  .setAction(async ({ round, price, allowBatch, scoreBatch }, hre) => {
    await hre.run("oracle:submit",   { round, price });
    await hre.run("oracle:allow",    { round, batch: allowBatch });
    await hre.run("oracle:score",    { round, batch: scoreBatch });
    await hre.run("oracle:finalise", { round });
    await hre.run("oracle:status",   { round });
  });
