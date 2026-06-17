import { expect } from "chai";
import { ethers } from "hardhat";
import type { Contract } from "ethers";

// ─────────────────────────────────────────────────────────────
//  ScoringLib Tests
//
//  ScoringLib is a pure internal library. We test it via a thin
//  harness contract (ScoringLibHarness) that exposes every
//  internal function as a public wrapper.
//
//  These tests run on the standard Hardhat network (no FHE node
//  required) because ScoringLib has zero FHE dependencies.
//
//  Price encoding reminder: uint64 with 6 decimal places.
//    $3,000.50  = 3_000_500_000n
//    $65,000.00 = 65_000_000_000n
// ─────────────────────────────────────────────────────────────

// ── Harness contract (deployed inline via bytecode) ───────────
const HARNESS_SOURCE = `
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;
import "../contracts/libraries/ScoringLib.sol";

contract ScoringLibHarness {
    function errorBps(uint64 predicted, uint64 actual) external pure returns (uint256) {
        return ScoringLib.errorBps(predicted, actual);
    }
    function basePoints(uint256 errBps) external pure returns (uint256) {
        return ScoringLib.basePoints(errBps);
    }
    function applyStreak(uint256 pts, uint32 streak) external pure returns (uint256) {
        return ScoringLib.applyStreak(pts, streak);
    }
    function totalPoints(uint64 predicted, uint64 actual, uint32 streak)
        external pure
        returns (uint256 errBps_, uint256 base, uint256 bonus, uint256 total)
    {
        return ScoringLib.totalPoints(predicted, actual, streak);
    }
    function extendsStreak(uint256 pts) external pure returns (bool) {
        return ScoringLib.extendsStreak(pts);
    }
    function streakMultiplier(uint32 streak) external pure returns (uint256) {
        return ScoringLib.streakMultiplier(streak);
    }
}`;

describe("ScoringLib", function () {
  let harness: Contract;

  // Price fixtures (6-decimal fixed-point)
  const ETH  = 3_000_000_000n; // $3,000.00
  const BTC  = 65_000_000_000n; // $65,000.00
  const LOW  = 100n;             // $0.000100

  before(async function () {
    const factory = await ethers.getContractFactory("ScoringLibHarness");
    harness = await factory.deploy();
    await harness.waitForDeployment();
  });

  // ─── errorBps ─────────────────────────────────────────────

  describe("errorBps()", function () {
    it("returns 0 when predicted equals actual", async function () {
      expect(await harness.errorBps(ETH, ETH)).to.equal(0n);
    });

    it("returns 100 bps (1%) for 1% over-estimate", async function () {
      // actual=$3000, predicted=$3030 → error=1%=100bps
      const predicted = 3_030_000_000n;
      expect(await harness.errorBps(predicted, ETH)).to.equal(100n);
    });

    it("returns 100 bps (1%) for 1% under-estimate", async function () {
      const predicted = 2_970_000_000n; // $2,970
      expect(await harness.errorBps(predicted, ETH)).to.equal(100n);
    });

    it("handles 5% error correctly", async function () {
      const predicted = 3_150_000_000n; // $3,150 = $3,000 + 5%
      expect(await harness.errorBps(predicted, ETH)).to.equal(500n);
    });

    it("handles 10% error correctly", async function () {
      const predicted = 3_300_000_000n; // $3,300 = $3,000 + 10%
      expect(await harness.errorBps(predicted, ETH)).to.equal(1_000n);
    });

    it("handles 20% error correctly", async function () {
      const predicted = 3_600_000_000n; // $3,600 = $3,000 + 20%
      expect(await harness.errorBps(predicted, ETH)).to.equal(2_000n);
    });

    it("handles 50% error correctly", async function () {
      const predicted = 4_500_000_000n; // $4,500 = $3,000 + 50%
      expect(await harness.errorBps(predicted, ETH)).to.equal(5_000n);
    });

    it("works with large BTC-scale prices", async function () {
      // BTC $65,000 predicted as $66,300 = +2%
      const predicted = 66_300_000_000n;
      expect(await harness.errorBps(predicted, BTC)).to.equal(200n);
    });

    it("works with tiny prices", async function () {
      // $0.000100 predicted as $0.000102 = +2%
      const predicted = 102n;
      expect(await harness.errorBps(predicted, LOW)).to.equal(200n);
    });

    it("is symmetric — over and under give same bps", async function () {
      const over  = 3_150_000_000n; // $3,000 + 5%
      const under = 2_850_000_000n; // $3,000 - 5%
      expect(await harness.errorBps(over, ETH)).to.equal(
        await harness.errorBps(under, ETH)
      );
    });
  });

  // ─── basePoints ───────────────────────────────────────────

  describe("basePoints()", function () {
    it("awards 100 pts for 0 bps error (exact)", async function () {
      expect(await harness.basePoints(0n)).to.equal(100n);
    });

    it("awards 100 pts at exactly 100 bps (1% boundary)", async function () {
      expect(await harness.basePoints(100n)).to.equal(100n);
    });

    it("awards 80 pts just above 1% boundary (101 bps)", async function () {
      expect(await harness.basePoints(101n)).to.equal(80n);
    });

    it("awards 80 pts at exactly 500 bps (5% boundary)", async function () {
      expect(await harness.basePoints(500n)).to.equal(80n);
    });

    it("awards 60 pts just above 5% boundary (501 bps)", async function () {
      expect(await harness.basePoints(501n)).to.equal(60n);
    });

    it("awards 60 pts at exactly 1000 bps (10% boundary)", async function () {
      expect(await harness.basePoints(1_000n)).to.equal(60n);
    });

    it("awards 30 pts just above 10% boundary (1001 bps)", async function () {
      expect(await harness.basePoints(1_001n)).to.equal(30n);
    });

    it("awards 30 pts at exactly 2000 bps (20% boundary)", async function () {
      expect(await harness.basePoints(2_000n)).to.equal(30n);
    });

    it("awards 0 pts above 20% error (2001 bps)", async function () {
      expect(await harness.basePoints(2_001n)).to.equal(0n);
    });

    it("awards 0 pts for catastrophic miss (10000 bps)", async function () {
      expect(await harness.basePoints(10_000n)).to.equal(0n);
    });
  });

  // ─── streakMultiplier ─────────────────────────────────────

  describe("streakMultiplier()", function () {
    it("returns 1000 (1.0×) for streak 0", async function () {
      expect(await harness.streakMultiplier(0)).to.equal(1_000n);
    });

    it("returns 1000 (1.0×) for streak 1", async function () {
      expect(await harness.streakMultiplier(1)).to.equal(1_000n);
    });

    it("returns 1000 (1.0×) for streak 2", async function () {
      expect(await harness.streakMultiplier(2)).to.equal(1_000n);
    });

    it("returns 1250 (1.25×) for streak 3", async function () {
      expect(await harness.streakMultiplier(3)).to.equal(1_250n);
    });

    it("returns 1250 (1.25×) for streak 4", async function () {
      expect(await harness.streakMultiplier(4)).to.equal(1_250n);
    });

    it("returns 1500 (1.50×) for streak 5", async function () {
      expect(await harness.streakMultiplier(5)).to.equal(1_500n);
    });

    it("returns 1500 (1.50×) for streak 10", async function () {
      expect(await harness.streakMultiplier(10)).to.equal(1_500n);
    });
  });

  // ─── applyStreak ──────────────────────────────────────────

  describe("applyStreak()", function () {
    it("100 pts × streak 0 = 100", async function () {
      expect(await harness.applyStreak(100n, 0)).to.equal(100n);
    });

    it("100 pts × streak 3 = 125", async function () {
      expect(await harness.applyStreak(100n, 3)).to.equal(125n);
    });

    it("100 pts × streak 5 = 150", async function () {
      expect(await harness.applyStreak(100n, 5)).to.equal(150n);
    });

    it("80 pts × streak 5 = 120", async function () {
      expect(await harness.applyStreak(80n, 5)).to.equal(120n);
    });

    it("0 pts × any streak = 0 (miss does not multiply)", async function () {
      expect(await harness.applyStreak(0n, 10)).to.equal(0n);
    });

    it("60 pts × streak 3 = 75 (floor division)", async function () {
      // 60 × 1250 / 1000 = 75
      expect(await harness.applyStreak(60n, 3)).to.equal(75n);
    });
  });

  // ─── extendsStreak ────────────────────────────────────────

  describe("extendsStreak()", function () {
    it("returns false for 0 pts", async function () {
      expect(await harness.extendsStreak(0n)).to.be.false;
    });

    it("returns false for 30 pts (Near tier)", async function () {
      expect(await harness.extendsStreak(30n)).to.be.false;
    });

    it("returns true for 60 pts (Close tier boundary)", async function () {
      expect(await harness.extendsStreak(60n)).to.be.true;
    });

    it("returns true for 80 pts (Sharp tier)", async function () {
      expect(await harness.extendsStreak(80n)).to.be.true;
    });

    it("returns true for 100 pts (Exact tier)", async function () {
      expect(await harness.extendsStreak(100n)).to.be.true;
    });
  });

  // ─── totalPoints (integration) ────────────────────────────

  describe("totalPoints() — end to end", function () {
    it("exact prediction, no streak → 100 base, 0 bonus, 100 total", async function () {
      const [errBps, base, bonus, total] =
        await harness.totalPoints(ETH, ETH, 0);
      expect(errBps).to.equal(0n);
      expect(base).to.equal(100n);
      expect(bonus).to.equal(0n);
      expect(total).to.equal(100n);
    });

    it("exact prediction, streak 5 → 100 base, 50 bonus, 150 total", async function () {
      const [errBps, base, bonus, total] =
        await harness.totalPoints(ETH, ETH, 5);
      expect(base).to.equal(100n);
      expect(bonus).to.equal(50n);
      expect(total).to.equal(150n);
    });

    it("5% error, streak 3 → 80 base, 20 bonus, 100 total", async function () {
      const predicted = 3_150_000_000n;
      const [errBps, base, bonus, total] =
        await harness.totalPoints(predicted, ETH, 3);
      expect(errBps).to.equal(500n);
      expect(base).to.equal(80n);
      expect(bonus).to.equal(20n);
      expect(total).to.equal(100n);
    });

    it("25% error, streak 10 → 0 pts (miss never multiplies)", async function () {
      const predicted = 3_750_000_000n; // $3,000 + 25%
      const [, base, bonus, total] =
        await harness.totalPoints(predicted, ETH, 10);
      expect(base).to.equal(0n);
      expect(bonus).to.equal(0n);
      expect(total).to.equal(0n);
    });

    it("1% boundary — predicted $3030 vs actual $3000 → Exact tier", async function () {
      const predicted = 3_030_000_000n;
      const [errBps, base] = await harness.totalPoints(predicted, ETH, 0);
      expect(errBps).to.equal(100n);
      expect(base).to.equal(100n); // exactly 1% = still Exact
    });

    it("just over 1% — predicted $3031 vs actual $3000 → Sharp tier", async function () {
      // $3031 / $3000 - 1 = 1.033...% > 1%
      const predicted = 3_031_000_000n;
      const [errBps, base] = await harness.totalPoints(predicted, ETH, 0);
      expect(errBps).to.be.greaterThan(100n);
      expect(base).to.equal(80n);
    });
  });
});
