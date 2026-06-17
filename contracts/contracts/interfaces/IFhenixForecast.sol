// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

// ─────────────────────────────────────────────────────────────
//  IFhenixForecast
//
//  Shared types, events, and errors for the Fhenix Forecast
//  contract system.
//
//  CoFHE decryption model:
//    Old (archived):   FHE.decrypt(ctHash)  — synchronous on-chain
//    Current CoFHE:    FHE.allowPublic(ctHash) on-chain
//                      client.decryptForTx(ctHash) off-chain
//                      FHE.publishDecryptResult(ctHash, plaintext, sig) on-chain
//
//  revealPrediction() is therefore replaced by:
//    allowDecrypt(roundId, user)  → marks ciphertext for public decryption
//    scoreReveal(roundId, user, plaintext, sig) → verifies + scores
// ─────────────────────────────────────────────────────────────

interface IFhenixForecast {

    // ─── Enums ────────────────────────────────────────────────

    enum RoundStatus {
        Open,       // Accepting predictions
        Locked,     // Submission window closed; awaiting oracle
        Revealing,  // Oracle posted price; awaiting off-chain decryptions
        Scoring,    // All reveals published on-chain; scoring in progress
        Closed      // Scored; leaderboard final
    }

    // ─── Structs ──────────────────────────────────────────────

    struct Round {
        uint256 id;
        string  assetSymbol;
        uint64  submissionDeadline;
        uint64  unlockTimestamp;
        uint64  actualPrice;
        address oracle;
        RoundStatus status;
        uint32  participantCount;
        bool    scored;
    }

    struct UserProfile {
        address wallet;
        uint256 totalPoints;
        uint32  roundsEntered;
        uint32  roundsWon;
        uint32  currentStreak;
        uint32  bestStreak;
        uint64  lastRoundId;
    }

    struct LeaderboardEntry {
        address wallet;
        uint256 totalPoints;
        uint32  currentStreak;
        uint32  roundsEntered;
        uint32  rank;
    }

    // ─── Events ───────────────────────────────────────────────

    // RoundManager
    event RoundCreated(
        uint256 indexed roundId,
        string          assetSymbol,
        uint64          submissionDeadline,
        uint64          unlockTimestamp,
        address indexed oracle
    );
    event RoundLocked(uint256 indexed roundId);
    event RoundRevealing(uint256 indexed roundId, uint64 actualPrice);
    event RoundClosed(uint256 indexed roundId);

    // PredictionVault
    event PredictionSubmitted(
        uint256 indexed roundId,
        address indexed user,
        bytes32         commitmentHash
    );
    // Emitted when allowPublic is called for a user's ciphertext (ready for off-chain decrypt)
    event PredictionDecryptAllowed(
        uint256 indexed roundId,
        address indexed user,
        uint256         ctHash        // euint64 handle — clients watch this to know what to decrypt
    );
    // Emitted after publishDecryptResult succeeds on-chain
    event PredictionRevealed(
        uint256 indexed roundId,
        address indexed user,
        uint64          predictedPrice
    );

    // Scorer
    event PointsAwarded(
        uint256 indexed roundId,
        address indexed user,
        uint64          predictedPrice,
        uint64          actualPrice,
        uint256         errorBps,
        uint256         basePoints,
        uint256         streakBonus,
        uint256         totalPoints
    );
    event RoundScored(uint256 indexed roundId, address indexed winner, uint256 winnerPoints);

    // ScoreRegistry
    event ProfileUpdated(address indexed user, uint256 newTotalPoints, uint32 newStreak);

    // ─── Errors ───────────────────────────────────────────────

    error Unauthorized();
    error RoundNotFound(uint256 roundId);
    error RoundNotOpen(uint256 roundId, RoundStatus current);
    error RoundNotLocked(uint256 roundId);
    error RoundAlreadyScored(uint256 roundId);
    error SubmissionDeadlinePassed(uint256 roundId, uint64 deadline);
    error UnlockTimestampNotReached(uint256 roundId, uint64 unlockAt);
    error AlreadySubmitted(uint256 roundId, address user);
    error NoPredictionFound(uint256 roundId, address user);
    error InvalidTimestamps(uint64 submissionDeadline, uint64 unlockTimestamp);
    error EmptyParticipantList();
    error BatchTooLarge(uint256 given, uint256 max);
    error ZeroAddress();
    error InvalidPrice();
    error DecryptNotVerified(uint256 roundId, address user);
    error PredictionAlreadyRevealed(uint256 roundId, address user);
}
