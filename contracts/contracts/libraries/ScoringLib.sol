// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

// ─────────────────────────────────────────────────────────────
//  ScoringLib
//
//  Pure, gas-optimised scoring logic. No storage, no state.
//  All functions are internal and inlined by the compiler.
//
//  Price encoding: uint64 with 6 decimal places.
//    e.g.  $3,000.00  = 3_000_000_000
//          $0.0001    = 100
//  This allows prices from $0.000001 to $18,446,744.073709551615
//  which covers every relevant crypto asset.
//
//  Basis points: 1 bp = 0.01%. 10_000 bp = 100%.
// ─────────────────────────────────────────────────────────────

library ScoringLib {

    // ─── Constants ────────────────────────────────────────────

    /// @dev Divisor for basis-point arithmetic.
    uint256 internal constant BPS = 10_000;

    // Tier thresholds in basis points (error %)
    uint256 internal constant TIER_EXACT_BPS  =   100; // ≤1%
    uint256 internal constant TIER_SHARP_BPS  =   500; // ≤5%
    uint256 internal constant TIER_CLOSE_BPS  = 1_000; // ≤10%
    uint256 internal constant TIER_NEAR_BPS   = 2_000; // ≤20%

    // Base points per tier
    uint256 internal constant PTS_EXACT = 100;
    uint256 internal constant PTS_SHARP =  80;
    uint256 internal constant PTS_CLOSE =  60;
    uint256 internal constant PTS_NEAR  =  30;
    uint256 internal constant PTS_MISS  =   0;

    // Streak thresholds
    uint32  internal constant STREAK_SMALL_THRESHOLD  = 3;
    uint32  internal constant STREAK_LARGE_THRESHOLD  = 5;

    // Streak multipliers scaled to 1_000 (1.0× = 1_000)
    uint256 internal constant STREAK_MULTIPLIER_NONE  = 1_000;
    uint256 internal constant STREAK_MULTIPLIER_SMALL = 1_250; // 1.25×
    uint256 internal constant STREAK_MULTIPLIER_LARGE = 1_500; // 1.50×

    // Minimum base points to count toward the accuracy streak
    uint256 internal constant STREAK_THRESHOLD_PTS = 60;

    // ─── Core scoring functions ────────────────────────────────

    /// @notice Compute |predicted - actual| / actual in basis points.
    /// @dev    Uses unchecked subtraction after safe max/min split.
    ///         Reverts via division-by-zero if actualPrice is 0 (caller
    ///         must validate the oracle price before calling).
    function errorBps(
        uint64 predictedPrice,
        uint64 actualPrice
    ) internal pure returns (uint256) {
        uint256 diff = predictedPrice > actualPrice
            ? uint256(predictedPrice) - uint256(actualPrice)
            : uint256(actualPrice)   - uint256(predictedPrice);

        // diff * 10_000 / actual — no overflow risk since both are uint64
        return (diff * BPS) / uint256(actualPrice);
    }

    /// @notice Map error basis points to base points for that tier.
    function basePoints(uint256 errBps) internal pure returns (uint256) {
        if (errBps <= TIER_EXACT_BPS) return PTS_EXACT;
        if (errBps <= TIER_SHARP_BPS) return PTS_SHARP;
        if (errBps <= TIER_CLOSE_BPS) return PTS_CLOSE;
        if (errBps <= TIER_NEAR_BPS)  return PTS_NEAR;
        return PTS_MISS;
    }

    /// @notice Apply streak multiplier to base points.
    /// @dev    Truncates to nearest integer (floor).
    function applyStreak(
        uint256 pts,
        uint32  streak
    ) internal pure returns (uint256) {
        if (pts == 0) return 0;
        uint256 multiplier = streakMultiplier(streak);
        return (pts * multiplier) / 1_000;
    }

    /// @notice Full score: apply streak to tier points.
    function totalPoints(
        uint64 predictedPrice,
        uint64 actualPrice,
        uint32 streak
    ) internal pure returns (
        uint256 errBps_,
        uint256 base,
        uint256 bonus,
        uint256 total
    ) {
        errBps_ = errorBps(predictedPrice, actualPrice);
        base    = basePoints(errBps_);
        total   = applyStreak(base, streak);
        bonus   = total - base;
    }

    /// @notice Return whether a base-point score extends the streak.
    function extendsStreak(uint256 pts) internal pure returns (bool) {
        return pts >= STREAK_THRESHOLD_PTS;
    }

    /// @notice Raw multiplier (scaled × 1_000) for a given streak length.
    function streakMultiplier(uint32 streak) internal pure returns (uint256) {
        if (streak >= STREAK_LARGE_THRESHOLD) return STREAK_MULTIPLIER_LARGE;
        if (streak >= STREAK_SMALL_THRESHOLD) return STREAK_MULTIPLIER_SMALL;
        return STREAK_MULTIPLIER_NONE;
    }

    /// @notice Human-readable tier name for a given error bps.
    ///         Off-chain use only (costs more gas due to string storage).
    function tierName(uint256 errBps) internal pure returns (string memory) {
        if (errBps <= TIER_EXACT_BPS) return "Exact";
        if (errBps <= TIER_SHARP_BPS) return "Sharp";
        if (errBps <= TIER_CLOSE_BPS) return "Close";
        if (errBps <= TIER_NEAR_BPS)  return "Near";
        return "Miss";
    }
}
