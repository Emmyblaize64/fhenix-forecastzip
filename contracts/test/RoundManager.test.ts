import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";

describe("RoundManager", function () {
  let roundManager: any;
  let owner: HardhatEthersSigner;
  let oracle: HardhatEthersSigner;
  let vault: HardhatEthersSigner;   // simulates PredictionVault
  let scorer: HardhatEthersSigner;  // simulates Scorer
  let stranger: HardhatEthersSigner;

  // Time helpers
  const ONE_HOUR = 3600;
  const ONE_DAY  = 86400;

  // Price: $3,000.00 in 6-decimal fixed-point
  const ACTUAL_PRICE = 3_000_000_000n;

  async function latestTs() {
    return BigInt(await time.latest());
  }

  async function createRound(overrides: Partial<{
    deadline: bigint;
    unlock: bigint;
    oracle: string;
    asset: string;
  }> = {}) {
    const now      = await latestTs();
    const deadline = overrides.deadline ?? now + BigInt(ONE_DAY);
    const unlock   = overrides.unlock   ?? deadline + BigInt(ONE_HOUR);
    const oracleAddr = overrides.oracle ?? oracle.address;
    const asset    = overrides.asset    ?? "ETH/USDC";

    return roundManager.createRound(asset, deadline, unlock, oracleAddr);
  }

  beforeEach(async function () {
    [owner, oracle, vault, scorer, stranger] = await ethers.getSigners();

    const RoundManager = await ethers.getContractFactory("RoundManager");
    roundManager = await RoundManager.deploy(owner.address);
    await roundManager.waitForDeployment();

    // Register vault as "scorer" for incrementParticipant
    await roundManager.setScorer(vault.address);
  });

  // ─── Deployment ───────────────────────────────────────────

  describe("Deployment", function () {
    it("sets owner correctly", async function () {
      expect(await roundManager.owner()).to.equal(owner.address);
    });

    it("initialises roundCount to 0", async function () {
      expect(await roundManager.roundCount()).to.equal(0n);
    });

    it("sets scorer (vault) correctly", async function () {
      expect(await roundManager.scorer()).to.equal(vault.address);
    });
  });

  // ─── createRound ──────────────────────────────────────────

  describe("createRound()", function () {
    it("creates a round and emits RoundCreated", async function () {
      const tx = await createRound();
      await expect(tx)
        .to.emit(roundManager, "RoundCreated")
        .withArgs(1n, "ETH/USDC", expect.anything(), expect.anything(), oracle.address);
    });

    it("increments roundCount", async function () {
      await createRound();
      await createRound();
      expect(await roundManager.roundCount()).to.equal(2n);
    });

    it("stores round with Open status", async function () {
      await createRound();
      const round = await roundManager.getRound(1n);
      expect(round.status).to.equal(0); // RoundStatus.Open = 0
      expect(round.assetSymbol).to.equal("ETH/USDC");
    });

    it("reverts if caller is not owner", async function () {
      const now = await latestTs();
      await expect(
        roundManager.connect(stranger).createRound(
          "ETH/USDC",
          now + BigInt(ONE_DAY),
          now + BigInt(ONE_DAY) + BigInt(ONE_HOUR),
          oracle.address
        )
      ).to.be.revertedWithCustomError(roundManager, "OwnableUnauthorizedAccount");
    });

    it("reverts if oracle is zero address", async function () {
      const now = await latestTs();
      await expect(
        roundManager.createRound(
          "ETH/USDC",
          now + BigInt(ONE_DAY),
          now + BigInt(ONE_DAY) + BigInt(ONE_HOUR),
          ethers.ZeroAddress
        )
      ).to.be.revertedWithCustomError(roundManager, "ZeroAddress");
    });

    it("reverts if submissionDeadline is in the past", async function () {
      const now = await latestTs();
      await expect(
        roundManager.createRound(
          "ETH/USDC",
          now - 1n,
          now + BigInt(ONE_HOUR),
          oracle.address
        )
      ).to.be.revertedWithCustomError(roundManager, "InvalidTimestamps");
    });

    it("reverts if unlockTimestamp is before submissionDeadline", async function () {
      const now = await latestTs();
      await expect(
        roundManager.createRound(
          "ETH/USDC",
          now + BigInt(ONE_DAY),
          now + BigInt(ONE_HOUR), // unlock BEFORE deadline
          oracle.address
        )
      ).to.be.revertedWithCustomError(roundManager, "InvalidTimestamps");
    });

    it("reverts if asset symbol is empty", async function () {
      const now = await latestTs();
      await expect(
        roundManager.createRound(
          "",
          now + BigInt(ONE_DAY),
          now + BigInt(ONE_DAY) + BigInt(ONE_HOUR),
          oracle.address
        )
      ).to.be.revertedWithCustomError(roundManager, "InvalidPrice");
    });
  });

  // ─── lockRound ────────────────────────────────────────────

  describe("lockRound()", function () {
    beforeEach(async function () {
      await createRound();
    });

    it("owner can lock an open round", async function () {
      await expect(roundManager.lockRound(1n))
        .to.emit(roundManager, "RoundLocked")
        .withArgs(1n);
      const round = await roundManager.getRound(1n);
      expect(round.status).to.equal(1); // Locked
    });

    it("oracle can lock a round", async function () {
      await expect(roundManager.connect(oracle).lockRound(1n))
        .to.emit(roundManager, "RoundLocked");
    });

    it("stranger cannot lock a round", async function () {
      await expect(
        roundManager.connect(stranger).lockRound(1n)
      ).to.be.revertedWithCustomError(roundManager, "Unauthorized");
    });

    it("cannot lock an already-locked round", async function () {
      await roundManager.lockRound(1n);
      await expect(roundManager.lockRound(1n))
        .to.be.revertedWithCustomError(roundManager, "RoundNotOpen");
    });
  });

  // ─── submitResult ─────────────────────────────────────────

  describe("submitResult()", function () {
    beforeEach(async function () {
      await createRound();
      await roundManager.lockRound(1n);
    });

    it("oracle can submit result after unlockTimestamp", async function () {
      const round = await roundManager.getRound(1n);
      await time.increaseTo(Number(round.unlockTimestamp));

      await expect(
        roundManager.connect(oracle).submitResult(1n, ACTUAL_PRICE)
      )
        .to.emit(roundManager, "RoundClosed")
        .withArgs(1n, ACTUAL_PRICE);

      const updated = await roundManager.getRound(1n);
      expect(updated.status).to.equal(2);      // Scoring
      expect(updated.actualPrice).to.equal(ACTUAL_PRICE);
    });

    it("reverts before unlockTimestamp", async function () {
      await expect(
        roundManager.connect(oracle).submitResult(1n, ACTUAL_PRICE)
      ).to.be.revertedWithCustomError(roundManager, "UnlockTimestampNotReached");
    });

    it("reverts if caller is not oracle", async function () {
      const round = await roundManager.getRound(1n);
      await time.increaseTo(Number(round.unlockTimestamp));

      await expect(
        roundManager.connect(stranger).submitResult(1n, ACTUAL_PRICE)
      ).to.be.revertedWithCustomError(roundManager, "Unauthorized");
    });

    it("reverts if price is zero", async function () {
      const round = await roundManager.getRound(1n);
      await time.increaseTo(Number(round.unlockTimestamp));

      await expect(
        roundManager.connect(oracle).submitResult(1n, 0n)
      ).to.be.revertedWithCustomError(roundManager, "InvalidPrice");
    });

    it("cannot submit result twice", async function () {
      const round = await roundManager.getRound(1n);
      await time.increaseTo(Number(round.unlockTimestamp));

      await roundManager.connect(oracle).submitResult(1n, ACTUAL_PRICE);
      await expect(
        roundManager.connect(oracle).submitResult(1n, ACTUAL_PRICE)
      ).to.be.revertedWithCustomError(roundManager, "RoundAlreadyScored");
    });
  });

  // ─── markScored ───────────────────────────────────────────

  describe("markScored()", function () {
    beforeEach(async function () {
      await createRound();
      const round = await roundManager.getRound(1n);
      await time.increaseTo(Number(round.unlockTimestamp));
      await roundManager.connect(oracle).submitResult(1n, ACTUAL_PRICE);

      // Register actual scorer
      await roundManager.setScorer(scorer.address);
    });

    it("scorer can mark a scoring round as closed", async function () {
      await roundManager.connect(scorer).markScored(1n);
      const round = await roundManager.getRound(1n);
      expect(round.status).to.equal(3); // Closed
      expect(round.scored).to.equal(true);
    });

    it("non-scorer cannot call markScored", async function () {
      await expect(
        roundManager.connect(stranger).markScored(1n)
      ).to.be.revertedWithCustomError(roundManager, "Unauthorized");
    });

    it("cannot mark an already-scored round", async function () {
      await roundManager.connect(scorer).markScored(1n);
      await expect(
        roundManager.connect(scorer).markScored(1n)
      ).to.be.revertedWithCustomError(roundManager, "RoundAlreadyScored");
    });
  });

  // ─── Views ────────────────────────────────────────────────

  describe("Views", function () {
    it("getRound() reverts on non-existent round", async function () {
      await expect(roundManager.getRound(99n))
        .to.be.revertedWithCustomError(roundManager, "RoundNotFound");
    });

    it("isRoundOpen() returns false after deadline", async function () {
      await createRound();
      const round = await roundManager.getRound(1n);
      await time.increaseTo(Number(round.submissionDeadline) + 1);
      expect(await roundManager.isRoundOpen(1n)).to.be.false;
    });

    it("isRoundOpen() returns true within deadline", async function () {
      await createRound();
      expect(await roundManager.isRoundOpen(1n)).to.be.true;
    });

    it("getRounds() returns paginated rounds newest-first", async function () {
      await createRound({ asset: "ETH/USDC" });
      await createRound({ asset: "BTC/USDC" });
      await createRound({ asset: "SOL/USDC" });

      const page = await roundManager.getRounds(0, 2);
      expect(page.length).to.equal(2);
      // Newest first: round 3 = SOL, round 2 = BTC
      expect(page[0].assetSymbol).to.equal("SOL/USDC");
      expect(page[1].assetSymbol).to.equal("BTC/USDC");
    });
  });

  // ─── Pausable ─────────────────────────────────────────────

  describe("Pausable", function () {
    it("owner can pause and unpause", async function () {
      await roundManager.pause();
      const now = await latestTs();
      await expect(
        roundManager.createRound(
          "ETH/USDC",
          now + BigInt(ONE_DAY),
          now + BigInt(ONE_DAY) + BigInt(ONE_HOUR),
          oracle.address
        )
      ).to.be.revertedWithCustomError(roundManager, "EnforcedPause");

      await roundManager.unpause();
      await expect(createRound()).to.not.be.reverted;
    });
  });
});
