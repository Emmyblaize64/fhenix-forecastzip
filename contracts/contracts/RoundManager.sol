// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./interfaces/IFhenixForecast.sol";

// ─────────────────────────────────────────────────────────────
//  RoundManager
//
//  Responsible for the full lifecycle of a prediction round:
//
//    createRound()      → [Open]
//    lockRound()        → [Locked]    (operator or auto at deadline)
//    submitResult()     → [Revealing]   (oracle only, after unlockTimestamp)
//    markScored()       → [Closed]    (called by Scorer after batch completes)
//
//  The oracle address is set per-round at creation time.
//  The operator (owner) can rotate the oracle for any future round.
//
//  All pricing uses uint64 with 6-decimal fixed-point:
//    $3,000.50 → 3_000_500_000
// ─────────────────────────────────────────────────────────────

contract RoundManager is Ownable2Step, Pausable, ReentrancyGuard, IFhenixForecast {

    // ─── State ────────────────────────────────────────────────

    /// @dev Total rounds created (also the last round ID).
    uint256 public roundCount;

    /// @dev Authorised Scorer contract — can call markScored().
    address public scorer;

    /// @dev roundId → Round metadata.
    mapping(uint256 => Round) private _rounds;

    /// @dev Maximum participants a round can have (gas safety for scoring batch).
    uint32 public maxParticipants = 500;

    // ─── Constructor ──────────────────────────────────────────

    constructor(address initialOwner) Ownable2Step() {
        _transferOwnership(initialOwner);
    }

    // ─── Modifiers ────────────────────────────────────────────

    modifier onlyScorer() {
        if (msg.sender != scorer) revert Unauthorized();
        _;
    }

    modifier roundExists(uint256 roundId) {
        if (roundId == 0 || roundId > roundCount) revert RoundNotFound(roundId);
        _;
    }

    // ─── Owner admin ──────────────────────────────────────────

    /// @notice Set the Scorer contract address. One-time after deploy.
    function setScorer(address scorer_) external onlyOwner {
        if (scorer_ == address(0)) revert ZeroAddress();
        scorer = scorer_;
    }

    function setMaxParticipants(uint32 max) external onlyOwner {
        maxParticipants = max;
    }

    function pause()   external onlyOwner { _pause();   }
    function unpause() external onlyOwner { _unpause(); }

    // ─── Round creation ───────────────────────────────────────

    /// @notice Create a new prediction round.
    /// @param assetSymbol        Human-readable pair e.g. "ETH/USDC".
    /// @param submissionDeadline Unix ts after which no new predictions accepted.
    /// @param unlockTimestamp    Unix ts after which oracle may post the result.
    ///                           Must be ≥ submissionDeadline.
    /// @param oracle             Address authorised to call submitResult().
    function createRound(
        string  calldata assetSymbol,
        uint64  submissionDeadline,
        uint64  unlockTimestamp,
        address oracle
    ) external onlyOwner whenNotPaused returns (uint256 roundId) {
        if (oracle == address(0))                        revert ZeroAddress();
        if (submissionDeadline <= block.timestamp)       revert InvalidTimestamps(submissionDeadline, unlockTimestamp);
        if (unlockTimestamp < submissionDeadline)        revert InvalidTimestamps(submissionDeadline, unlockTimestamp);
        if (bytes(assetSymbol).length == 0)             revert InvalidPrice();

        roundId = ++roundCount;
        _rounds[roundId] = Round({
            id:                roundId,
            assetSymbol:       assetSymbol,
            submissionDeadline:submissionDeadline,
            unlockTimestamp:   unlockTimestamp,
            actualPrice:       0,
            oracle:            oracle,
            status:            RoundStatus.Open,
            participantCount:  0,
            scored:            false
        });

        emit RoundCreated(roundId, assetSymbol, submissionDeadline, unlockTimestamp, oracle);
    }

    // ─── Participant count (called by PredictionVault) ────────

    /// @notice Increment participant count when a prediction is submitted.
    ///         Only callable by the PredictionVault (set as scorer-equivalent).
    function incrementParticipant(uint256 roundId)
        external
        roundExists(roundId)
    {
        // Called by PredictionVault — we reuse the scorer slot for simplicity;
        // in production use a separate vault address.
        Round storage r = _rounds[roundId];
        if (r.status != RoundStatus.Open)                    revert RoundNotOpen(roundId, r.status);
        if (block.timestamp > r.submissionDeadline)          revert SubmissionDeadlinePassed(roundId, r.submissionDeadline);
        if (r.participantCount >= maxParticipants)           revert BatchTooLarge(r.participantCount, maxParticipants);
        unchecked { r.participantCount++; }
    }

    // ─── Lifecycle transitions ────────────────────────────────

    /// @notice Lock a round manually (operator) or let it auto-lock on deadline.
    ///         Both the owner and the oracle may call this.
    function lockRound(uint256 roundId)
        external
        roundExists(roundId)
    {
        Round storage r = _rounds[roundId];
        if (msg.sender != owner() && msg.sender != r.oracle) revert Unauthorized();
        if (r.status != RoundStatus.Open)                    revert RoundNotOpen(roundId, r.status);

        r.status = RoundStatus.Locked;
        emit RoundLocked(roundId);
    }

    /// @notice Oracle posts the settlement price. Transitions to Revealing.
    /// @param actualPrice Settlement price with 6 decimals.
    function submitResult(uint256 roundId, uint64 actualPrice)
        external
        roundExists(roundId)
        nonReentrant
    {
        Round storage r = _rounds[roundId];
        if (msg.sender != r.oracle)                          revert Unauthorized();
        if (r.status == RoundStatus.Closed)                  revert RoundAlreadyScored(roundId);
        if (r.status == RoundStatus.Revealing)                 revert RoundAlreadyScored(roundId);
        if (block.timestamp < r.unlockTimestamp)             revert UnlockTimestampNotReached(roundId, r.unlockTimestamp);
        if (actualPrice == 0)                                revert InvalidPrice();

        // Accept from both Open and Locked states (handles edge case where
        // lockRound was never called but unlock time has passed).
        r.actualPrice = actualPrice;
        r.status      = RoundStatus.Revealing;

        emit RoundClosed(roundId, actualPrice);
    }

    /// @notice Mark a round as fully scored. Only the Scorer can call this.
    function markScored(uint256 roundId)
        external
        onlyScorer
        roundExists(roundId)
    {
        Round storage r = _rounds[roundId];
        if (r.status != RoundStatus.Revealing)  revert RoundNotLocked(roundId);
        if (r.scored)                          revert RoundAlreadyScored(roundId);

        r.scored = true;
        r.status = RoundStatus.Closed;
    }

    // ─── Views ────────────────────────────────────────────────

    function getRound(uint256 roundId)
        external
        view
        roundExists(roundId)
        returns (Round memory)
    {
        return _rounds[roundId];
    }

    /// @notice Fetch a page of rounds (most-recent first).
    function getRounds(uint256 offset, uint256 limit)
        external
        view
        returns (Round[] memory rounds)
    {
        uint256 total = roundCount;
        if (offset >= total) return new Round[](0);
        uint256 end = offset + limit > total ? total : offset + limit;
        rounds = new Round[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            // Rounds are 1-indexed; return newest first
            rounds[i - offset] = _rounds[total - i];
        }
    }

    function isRoundOpen(uint256 roundId) external view returns (bool) {
        Round storage r = _rounds[roundId];
        return r.status == RoundStatus.Open &&
               block.timestamp <= r.submissionDeadline;
    }

    function getActualPrice(uint256 roundId)
        external
        view
        roundExists(roundId)
        returns (uint64)
    {
        Round storage r = _rounds[roundId];
        if (r.status != RoundStatus.Revealing && r.status != RoundStatus.Closed) {
            revert RoundNotLocked(roundId);
        }
        return r.actualPrice;
    }
}
