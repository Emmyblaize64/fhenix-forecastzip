import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";

// ─────────────────────────────────────────────────────────────
//  Scorer Integration Tests (CoFHE version)
//
//  Scorer now uses a two-phase CoFHE decryption flow:
//    Phase A: allowBatch()  → FHE.allowPublic() per user
//    Phase B: scoreBatch()  → FHE.publishDecryptResult() + score
//
//  Strategy: deploy MockPredictionVault and MockScorer that bypass
//  real FHE operations so logic can be tested on the standard
//  Hardhat network without an FHE node.
//
//  MockPredictionVault replaces:
//    allowDecrypt()  → no-op (returns a fake ctHash)
//    scoreReveal()   → returns plaintext directly (skips publishDecryptResult)
//    hasRevealed()   → standard bool mapping
//
//  Real FHE signature verification (FHE.publishDecryptResult) is
//  covered by test/fhe/PredictionVault.fhe.test.ts against the
//  CoFHE mock contracts injected by @cofhe/hardhat-plugin.
// ─────────────────────────────────────────────────────────────

describe("Scorer", function () {
  let scorer: any;
  let roundManager: any;
  let mockVault: any;
  let registry: any;

  let owner: HardhatEthersSigner;
  let oracle: HardhatEthersSigner;
  let alice: HardhatEthersSigner;
  let bob: HardhatEthersSigner;
  let carol: HardhatEthersSigner;
  let stranger: HardhatEthersSigner;

  const ONE_HOUR = 3600;
  const ONE_DAY  = 86400;

  const ETH_ACTUAL = 3_000_000_000n;
  const ETH_EXACT  = 3_000_000_000n; // 0%  → 100 pts
  const ETH_SHARP  = 3_090_000_000n; // 3%  → 80 pts
  const ETH_CLOSE  = 3_270_000_000n; // 9%  → 60 pts
  const ETH_NEAR   = 3_540_000_000n; // 18% → 30 pts
  const ETH_MISS   = 4_500_000_000n; // 50% → 0 pts

  // Fake Threshold Network signature (accepted by MockPredictionVault.scoreReveal)
  const FAKE_SIG = "0x" + "ab".repeat(65);

  async function latestTs() {
    return BigInt(await time.latest());
  }

  // Deploy RoundManager, create a round, advance to Revealing state
  async function setupRound(): Promise<bigint> {
    const now      = await latestTs();
    const deadline = now + BigInt(ONE_DAY);
    const unlock   = deadline + BigInt(ONE_HOUR);

    const tx = await roundManager.createRound("ETH/USDC", deadline, unlock, oracle.address);
    const receipt = await tx.wait();
    const event = receipt?.logs
      .map((l: any) => { try { return roundManager.interface.parseLog(l); } catch { return null; } })
      .find((e: any) => e?.name === "RoundCreated");
    return event?.args.roundId ?? 1n;
  }

  async function advanceToRevealing(roundId: bigint) {
    const round = await roundManager.getRound(roundId);
    await time.increaseTo(Number(round.unlockTimestamp));
    // submitResult → RoundStatus.Revealing
    await roundManager.connect(oracle).submitResult(roundId, ETH_ACTUAL);
  }

  beforeEach(async function () {
    [owner, oracle, alice, bob, carol, stranger] = await ethers.getSigners();

    const RoundManager  = await ethers.getContractFactory("RoundManager");
    const ScoreRegistry = await ethers.getContractFactory("ScoreRegistry");
    const MockVault     = await ethers.getContractFactory("MockPredictionVaultCoFHE");
    const Scorer        = await ethers.getContractFactory("Scorer");

    roundManager = await RoundManager.deploy(owner.address);
    registry     = await ScoreRegistry.deploy(owner.address);
    await roundManager.waitForDeployment();
    await registry.waitForDeployment();

    mockVault = await MockVault.deploy();
    await mockVault.waitForDeployment();

    scorer = await Scorer.deploy(
      owner.address,
      await roundManager.getAddress(),
      await mockVault.getAddress(),
      await registry.getAddress()
    );
    await scorer.waitForDeployment();

    // Wire: RoundManager accepts mockVault for incrementParticipant
    await roundManager.setScorer(await mockVault.getAddress());
    // PredictionVault grants Scorer access to allowDecrypt/scoreReveal
    await mockVault.setScorer(await scorer.getAddress());
    await registry.setScorer(await scorer.getAddress());
  });

  // ─── allowBatch ───────────────────────────────────────────

  describe("allowBatch()", function () {
    it("calls allowDecrypt for each participant and emits AllowBatchDone", async function () {
      const roundId = await setupRound();
      await mockVault.setMockPrediction(roundId, alice.address, ETH_EXACT);
      await advanceToRevealing(roundId);

      await expect(scorer.allowBatch(roundId, [alice.address]))
        .to.emit(scorer, "AllowBatchDone")
        .withArgs(roundId, 1n);

      expect(await scorer.allowedCount(roundId)).to.equal(1n);
    });

    it("reverts if round is not in Revealing status", async function () {
      const roundId = await setupRound();
      await expect(scorer.allowBatch(roundId, [alice.address]))
        .to.be.revertedWithCustomError(scorer, "RoundNotLocked");
    });

    it("reverts with empty participant list", async function () {
      const roundId = await setupRound();
      await advanceToRevealing(roundId);
      await expect(scorer.allowBatch(roundId, []))
        .to.be.revertedWithCustomError(scorer, "EmptyParticipantList");
    });

    it("reverts if batch exceeds MAX_ALLOW_BATCH (50)", async function () {
      const roundId = await setupRound();
      await advanceToRevealing(roundId);
      const bigBatch = Array(51).fill(alice.address);
      await expect(scorer.allowBatch(roundId, bigBatch))
        .to.be.revertedWithCustomError(scorer, "BatchTooLarge");
    });

    it("non-owner cannot call allowBatch", async function () {
      const roundId = await setupRound();
      await advanceToRevealing(roundId);
      await expect(scorer.connect(stranger).allowBatch(roundId, [alice.address]))
        .to.be.revertedWithCustomError(scorer, "OwnableUnauthorizedAccount");
    });
  });

  // ─── scoreBatch ───────────────────────────────────────────

  describe("scoreBatch()", function () {
    async function allowAndScore(
      roundId: bigint,
      participants: HardhatEthersSigner[],
      prices: bigint[]
    ) {
      for (let i = 0; i < participants.length; i++) {
        await mockVault.setMockPrediction(roundId, participants[i].address, prices[i]);
      }
      await advanceToRevealing(roundId);
      await scorer.allowBatch(roundId, participants.map((p) => p.address));

      const reveals = participants.map((p, i) => ({
        user:      p.address,
        plaintext: prices[i],
        signature: FAKE_SIG,
      }));
      return scorer.scoreBatch(roundId, reveals);
    }

    it("scores exact prediction (0% error → 100 pts)", async function () {
      const roundId = await setupRound();
      await allowAndScore(roundId, [alice], [ETH_EXACT]);
      expect((await registry.getProfile(alice.address)).totalPoints).to.equal(100n);
    });

    it("scores sharp prediction (3% error → 80 pts)", async function () {
      const roundId = await setupRound();
      await allowAndScore(roundId, [alice], [ETH_SHARP]);
      expect((await registry.getProfile(alice.address)).totalPoints).to.equal(80n);
    });

    it("scores close prediction (9% error → 60 pts)", async function () {
      const roundId = await setupRound();
      await allowAndScore(roundId, [alice], [ETH_CLOSE]);
      expect((await registry.getProfile(alice.address)).totalPoints).to.equal(60n);
    });

    it("scores near prediction (18% error → 30 pts)", async function () {
      const roundId = await setupRound();
      await allowAndScore(roundId, [alice], [ETH_NEAR]);
      expect((await registry.getProfile(alice.address)).totalPoints).to.equal(30n);
    });

    it("scores a miss (50% error → 0 pts)", async function () {
      const roundId = await setupRound();
      await allowAndScore(roundId, [alice], [ETH_MISS]);
      expect((await registry.getProfile(alice.address)).totalPoints).to.equal(0n);
    });

    it("emits PointsAwarded with correct fields", async function () {
      const roundId = await setupRound();
      await mockVault.setMockPrediction(roundId, alice.address, ETH_EXACT);
      await advanceToRevealing(roundId);
      await scorer.allowBatch(roundId, [alice.address]);

      await expect(
        scorer.scoreBatch(roundId, [{ user: alice.address, plaintext: ETH_EXACT, signature: FAKE_SIG }])
      )
        .to.emit(scorer, "PointsAwarded")
        .withArgs(roundId, alice.address, ETH_EXACT, ETH_ACTUAL, 0n, 100n, 0n, 100n);
    });

    it("applies 1.5× streak multiplier after 5 consecutive accurate rounds", async function () {
      for (let i = 0; i < 5; i++) {
        const roundId = await setupRound();
        await allowAndScore(roundId, [alice], [ETH_EXACT]);
        await scorer.finaliseRound(roundId);
      }
      // 6th round — streak = 5 → 100 × 1.5 = 150
      const roundId = await setupRound();
      await mockVault.setMockPrediction(roundId, alice.address, ETH_EXACT);
      await advanceToRevealing(roundId);
      await scorer.allowBatch(roundId, [alice.address]);

      await expect(
        scorer.scoreBatch(roundId, [{ user: alice.address, plaintext: ETH_EXACT, signature: FAKE_SIG }])
      )
        .to.emit(scorer, "PointsAwarded")
        .withArgs(roundId, alice.address, ETH_EXACT, ETH_ACTUAL, 0n, 100n, 50n, 150n);
    });

    it("tracks round winner across multiple participants", async function () {
      const roundId = await setupRound();
      await allowAndScore(roundId, [alice, bob, carol], [ETH_EXACT, ETH_SHARP, ETH_MISS]);
      expect(await scorer.roundWinner(roundId)).to.equal(alice.address);
      expect(await scorer.roundWinnerPoints(roundId)).to.equal(100n);
    });

    it("reverts with empty reveal list", async function () {
      const roundId = await setupRound();
      await advanceToRevealing(roundId);
      await expect(scorer.scoreBatch(roundId, []))
        .to.be.revertedWithCustomError(scorer, "EmptyParticipantList");
    });

    it("reverts if batch exceeds MAX_SCORE_BATCH (20)", async function () {
      const roundId = await setupRound();
      await advanceToRevealing(roundId);
      const bigBatch = Array(21).fill({ user: alice.address, plaintext: ETH_EXACT, signature: FAKE_SIG });
      await expect(scorer.scoreBatch(roundId, bigBatch))
        .to.be.revertedWithCustomError(scorer, "BatchTooLarge");
    });

    it("non-owner cannot call scoreBatch", async function () {
      const roundId = await setupRound();
      await advanceToRevealing(roundId);
      await expect(
        scorer.connect(stranger).scoreBatch(roundId, [
          { user: alice.address, plaintext: ETH_EXACT, signature: FAKE_SIG }
        ])
      ).to.be.revertedWithCustomError(scorer, "OwnableUnauthorizedAccount");
    });

    it("tracks scoredCount across multiple scoreBatch calls", async function () {
      const roundId = await setupRound();
      await mockVault.setMockPrediction(roundId, alice.address, ETH_EXACT);
      await mockVault.setMockPrediction(roundId, bob.address,   ETH_SHARP);
      await advanceToRevealing(roundId);
      await scorer.allowBatch(roundId, [alice.address, bob.address]);

      await scorer.scoreBatch(roundId, [{ user: alice.address, plaintext: ETH_EXACT, signature: FAKE_SIG }]);
      expect(await scorer.scoredCount(roundId)).to.equal(1n);

      await scorer.scoreBatch(roundId, [{ user: bob.address, plaintext: ETH_SHARP, signature: FAKE_SIG }]);
      expect(await scorer.scoredCount(roundId)).to.equal(2n);
    });
  });

  // ─── finaliseRound ────────────────────────────────────────

  describe("finaliseRound()", function () {
    it("emits RoundScored and marks round Closed", async function () {
      const roundId = await setupRound();
      await mockVault.setMockPrediction(roundId, alice.address, ETH_EXACT);
      await advanceToRevealing(roundId);
      await scorer.allowBatch(roundId, [alice.address]);
      await scorer.scoreBatch(roundId, [{ user: alice.address, plaintext: ETH_EXACT, signature: FAKE_SIG }]);

      await expect(scorer.finaliseRound(roundId))
        .to.emit(scorer, "RoundScored")
        .withArgs(roundId, alice.address, 100n);

      const round = await roundManager.getRound(roundId);
      expect(round.status).to.equal(4); // Closed (enum index 4 after adding Revealing)
    });
  });

  // ─── remainingToScore ─────────────────────────────────────

  describe("remainingToScore()", function () {
    it("returns 0 after all participants scored", async function () {
      const roundId = await setupRound();
      await mockVault.setMockPrediction(roundId, alice.address, ETH_EXACT);
      await advanceToRevealing(roundId);
      await scorer.allowBatch(roundId, [alice.address]);
      await scorer.scoreBatch(roundId, [{ user: alice.address, plaintext: ETH_EXACT, signature: FAKE_SIG }]);

      expect(await scorer.remainingToScore(roundId)).to.equal(0n);
    });
  });
});
