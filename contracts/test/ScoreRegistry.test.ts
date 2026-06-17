import { expect } from "chai";
import { ethers } from "hardhat";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";

describe("ScoreRegistry", function () {
  let registry: any;
  let owner: HardhatEthersSigner;
  let scorer: HardhatEthersSigner;
  let alice: HardhatEthersSigner;
  let bob: HardhatEthersSigner;
  let carol: HardhatEthersSigner;
  let stranger: HardhatEthersSigner;

  beforeEach(async function () {
    [owner, scorer, alice, bob, carol, stranger] = await ethers.getSigners();

    const ScoreRegistry = await ethers.getContractFactory("ScoreRegistry");
    registry = await ScoreRegistry.deploy(owner.address);
    await registry.waitForDeployment();

    await registry.setScorer(scorer.address);
  });

  // ─── Access control ───────────────────────────────────────

  describe("Access control", function () {
    it("non-scorer cannot call recordScore", async function () {
      await expect(
        registry.connect(stranger).recordScore(alice.address, 1, 100n, 100n, false)
      ).to.be.revertedWithCustomError(registry, "Unauthorized");
    });

    it("non-owner cannot setScorer", async function () {
      await expect(
        registry.connect(stranger).setScorer(stranger.address)
      ).to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount");
    });

    it("setScorer reverts on zero address", async function () {
      await expect(
        registry.setScorer(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(registry, "ZeroAddress");
    });
  });

  // ─── recordScore ──────────────────────────────────────────

  describe("recordScore()", function () {
    it("initialises a new user profile on first record", async function () {
      await registry.connect(scorer).recordScore(alice.address, 1, 100n, 100n, true);
      const profile = await registry.getProfile(alice.address);
      expect(profile.wallet).to.equal(alice.address);
      expect(profile.totalPoints).to.equal(100n);
      expect(profile.roundsEntered).to.equal(1);
      expect(profile.roundsWon).to.equal(1);
    });

    it("accumulates points across multiple rounds", async function () {
      await registry.connect(scorer).recordScore(alice.address, 1, 100n, 100n, false);
      await registry.connect(scorer).recordScore(alice.address, 2, 80n, 80n, false);
      await registry.connect(scorer).recordScore(alice.address, 3, 60n, 60n, false);

      const profile = await registry.getProfile(alice.address);
      expect(profile.totalPoints).to.equal(240n);
      expect(profile.roundsEntered).to.equal(3);
    });

    it("increments streak on qualifying scores (≥60 base pts)", async function () {
      await registry.connect(scorer).recordScore(alice.address, 1, 100n, 100n, false); // extends
      await registry.connect(scorer).recordScore(alice.address, 2, 80n, 80n, false);   // extends
      await registry.connect(scorer).recordScore(alice.address, 3, 60n, 60n, false);   // extends

      const profile = await registry.getProfile(alice.address);
      expect(profile.currentStreak).to.equal(3);
      expect(profile.bestStreak).to.equal(3);
    });

    it("resets streak on miss (0 base pts)", async function () {
      await registry.connect(scorer).recordScore(alice.address, 1, 100n, 100n, false);
      await registry.connect(scorer).recordScore(alice.address, 2, 100n, 100n, false);
      expect((await registry.getProfile(alice.address)).currentStreak).to.equal(2);

      // Miss (0 base points → streak resets)
      await registry.connect(scorer).recordScore(alice.address, 3, 0n, 0n, false);
      const profile = await registry.getProfile(alice.address);
      expect(profile.currentStreak).to.equal(0);
      expect(profile.bestStreak).to.equal(2); // preserved
    });

    it("resets streak on near-miss (30 base pts < 60 threshold)", async function () {
      await registry.connect(scorer).recordScore(alice.address, 1, 100n, 100n, false);
      await registry.connect(scorer).recordScore(alice.address, 2, 30n, 30n, false); // 30 < 60
      const profile = await registry.getProfile(alice.address);
      expect(profile.currentStreak).to.equal(0);
    });

    it("tracks best streak correctly", async function () {
      // streak of 3
      for (let i = 1; i <= 3; i++) {
        await registry.connect(scorer).recordScore(alice.address, i, 100n, 100n, false);
      }
      // miss
      await registry.connect(scorer).recordScore(alice.address, 4, 0n, 0n, false);
      // streak of 2
      for (let i = 5; i <= 6; i++) {
        await registry.connect(scorer).recordScore(alice.address, i, 100n, 100n, false);
      }

      const profile = await registry.getProfile(alice.address);
      expect(profile.currentStreak).to.equal(2);
      expect(profile.bestStreak).to.equal(3);
    });

    it("emits ProfileUpdated event", async function () {
      await expect(
        registry.connect(scorer).recordScore(alice.address, 1, 100n, 100n, false)
      )
        .to.emit(registry, "ProfileUpdated")
        .withArgs(alice.address, 100n, 1n);
    });
  });

  // ─── Leaderboard ordering ─────────────────────────────────

  describe("Leaderboard ordering", function () {
    it("maintains descending order across multiple users", async function () {
      await registry.connect(scorer).recordScore(alice.address, 1, 80n,  80n,  false);
      await registry.connect(scorer).recordScore(bob.address,   1, 100n, 100n, true);
      await registry.connect(scorer).recordScore(carol.address, 1, 60n,  60n,  false);

      const entries = await registry.getLeaderboard(0, 10);
      expect(entries[0].wallet).to.equal(bob.address);   // 100 pts
      expect(entries[1].wallet).to.equal(alice.address); // 80 pts
      expect(entries[2].wallet).to.equal(carol.address); // 60 pts
    });

    it("re-sorts correctly when a user's score increases", async function () {
      await registry.connect(scorer).recordScore(alice.address, 1, 80n,  80n,  false);
      await registry.connect(scorer).recordScore(bob.address,   1, 100n, 100n, true);

      // Alice now overtakes bob
      await registry.connect(scorer).recordScore(alice.address, 2, 50n, 50n, false);
      // alice total = 130, bob = 100

      const entries = await registry.getLeaderboard(0, 10);
      expect(entries[0].wallet).to.equal(alice.address);
      expect(entries[1].wallet).to.equal(bob.address);
    });

    it("getRank() returns correct 1-indexed rank", async function () {
      await registry.connect(scorer).recordScore(alice.address, 1, 100n, 100n, false);
      await registry.connect(scorer).recordScore(bob.address,   1, 80n,  80n,  false);
      await registry.connect(scorer).recordScore(carol.address, 1, 60n,  60n,  false);

      expect(await registry.getRank(alice.address)).to.equal(1n);
      expect(await registry.getRank(bob.address)).to.equal(2n);
      expect(await registry.getRank(carol.address)).to.equal(3n);
    });

    it("getRank() returns 0 for unranked user", async function () {
      expect(await registry.getRank(stranger.address)).to.equal(0n);
    });

    it("getLeaderboard() returns correct rank fields", async function () {
      await registry.connect(scorer).recordScore(alice.address, 1, 100n, 100n, false);
      await registry.connect(scorer).recordScore(bob.address,   1, 80n,  80n,  false);

      const entries = await registry.getLeaderboard(0, 10);
      expect(entries[0].rank).to.equal(1n);
      expect(entries[1].rank).to.equal(2n);
    });

    it("getLeaderboard() returns empty array when offset exceeds size", async function () {
      await registry.connect(scorer).recordScore(alice.address, 1, 100n, 100n, false);
      const entries = await registry.getLeaderboard(5, 10);
      expect(entries.length).to.equal(0);
    });

    it("leaderboardSize() reflects all unique users", async function () {
      await registry.connect(scorer).recordScore(alice.address, 1, 100n, 100n, false);
      await registry.connect(scorer).recordScore(bob.address,   1, 80n,  80n,  false);
      expect(await registry.leaderboardSize()).to.equal(2n);
    });

    it("leaderboardSize() does not double-count repeat scorers", async function () {
      await registry.connect(scorer).recordScore(alice.address, 1, 100n, 100n, false);
      await registry.connect(scorer).recordScore(alice.address, 2, 100n, 100n, false);
      expect(await registry.leaderboardSize()).to.equal(1n);
    });
  });

  // ─── Batch getProfiles ────────────────────────────────────

  describe("getProfiles()", function () {
    it("returns profiles for multiple addresses in one call", async function () {
      await registry.connect(scorer).recordScore(alice.address, 1, 100n, 100n, true);
      await registry.connect(scorer).recordScore(bob.address,   1, 80n,  80n,  false);

      const profiles = await registry.getProfiles([alice.address, bob.address]);
      expect(profiles[0].totalPoints).to.equal(100n);
      expect(profiles[1].totalPoints).to.equal(80n);
    });

    it("returns zero-value profile for unknown address", async function () {
      const profiles = await registry.getProfiles([stranger.address]);
      expect(profiles[0].wallet).to.equal(ethers.ZeroAddress);
      expect(profiles[0].totalPoints).to.equal(0n);
    });
  });
});
