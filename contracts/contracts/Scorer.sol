// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./interfaces/IFhenixForecast.sol";
import "./libraries/ScoringLib.sol";
import "./RoundManager.sol";
import "./PredictionVault.sol";
import "./ScoreRegistry.sol";

// ─────────────────────────────────────────────────────────────
//  Scorer  (CoFHE version)
//
//  Orchestrates the two-phase CoFHE scoring flow:
//
//  PHASE A — allowBatch(roundId, participants[])
//    For each participant: calls vault.allowDecrypt() → FHE.allowPublic()
//    Emits PredictionDecryptAllowed events with ctHash values.
//    Off-chain keeper watches these events and calls:
//      decryptForTx(ctHash).withoutPermit().execute()
//    for each — receiving { ctHash, decryptedValue, signature }.
//
//  PHASE B — scoreBatch(roundId, reveals[])
//    For each reveal: calls vault.scoreReveal(roundId, user, plaintext, sig)
//    which calls FHE.publishDecryptResult(), verifying the Threshold Network sig.
//    Then scores with ScoringLib and writes to ScoreRegistry.
//
//  Old FHE.decrypt() synchronous flow is NOT supported in CoFHE.
//  Decryption is always off-chain via the Threshold Network.
// ─────────────────────────────────────────────────────────────

contract Scorer is Ownable2Step, ReentrancyGuard, IFhenixForecast {
    using ScoringLib for *;

    // ─── Types ────────────────────────────────────────────────

    /// @notice Payload for one reveal in scoreBatch().
    struct RevealInput {
        address user;
        uint64  plaintext;      // from decryptForTx result.decryptedValue
        bytes   signature;      // from decryptForTx result.signature
    }

    // ─── Constants ────────────────────────────────────────────

    uint256 public constant MAX_ALLOW_BATCH = 50;  // allowDecrypt calls per tx
    uint256 public constant MAX_SCORE_BATCH = 20;  // scoreReveal calls per tx (heavier gas)

    // ─── State ────────────────────────────────────────────────

    RoundManager    public immutable roundManager;
    PredictionVault public immutable vault;
    ScoreRegistry   public immutable registry;

    mapping(uint256 => uint256) public allowedCount;   // roundId → # allowed for decrypt
    mapping(uint256 => uint256) public scoredCount;    // roundId → # scored

    mapping(uint256 => address) public roundWinner;
    mapping(uint256 => uint256) public roundWinnerPoints;

    // ─── Events ───────────────────────────────────────────────

    event AllowBatchDone(uint256 indexed roundId, uint256 batchEnd);
    event ScoreBatchDone(uint256 indexed roundId, uint256 batchEnd);

    // ─── Constructor ──────────────────────────────────────────

    constructor(
        address initialOwner,
        address roundManager_,
        address vault_,
        address registry_
    ) Ownable2Step() {
        if (roundManager_ == address(0)) revert ZeroAddress();
        if (vault_        == address(0)) revert ZeroAddress();
        if (registry_     == address(0)) revert ZeroAddress();

        _transferOwnership(initialOwner);
        roundManager = RoundManager(roundManager_);
        vault        = PredictionVault(vault_);
        registry     = ScoreRegistry(registry_);
    }

    // ─── Phase A: Allow batch ──────────────────────────────────

    /// @notice Mark a batch of participants' ciphertexts as publicly decryptable.
    ///         Emits PredictionDecryptAllowed for each so off-chain keepers know
    ///         which ctHash values to decrypt via decryptForTx.
    ///
    /// @param roundId      Round in Revealing status.
    /// @param participants Slice of participants to allow this tx.
    function allowBatch(
        uint256   roundId,
        address[] calldata participants
    ) external onlyOwner nonReentrant {
        if (participants.length == 0)                  revert EmptyParticipantList();
        if (participants.length > MAX_ALLOW_BATCH)     revert BatchTooLarge(participants.length, MAX_ALLOW_BATCH);

        IFhenixForecast.Round memory round = roundManager.getRound(roundId);
        if (round.status != IFhenixForecast.RoundStatus.Revealing)
            revert RoundNotLocked(roundId);

        for (uint256 i = 0; i < participants.length; i++) {
            address user = participants[i];
            if (!vault.hasPredicted(roundId, user)) continue;
            if (vault.hasRevealed(roundId, user)) continue;

            // allowPublic emitted inside vault; event carries ctHash for off-chain
            vault.allowDecrypt(roundId, user);
        }

        allowedCount[roundId] += participants.length;
        emit AllowBatchDone(roundId, allowedCount[roundId]);
    }

    // ─── Phase B: Score batch ──────────────────────────────────

    /// @notice Submit off-chain decryption results and score them.
    ///         Each RevealInput is the output of:
    ///           const result = await client.decryptForTx(ctHash).withoutPermit().execute();
    ///           { user, plaintext: result.decryptedValue, signature: result.signature }
    ///
    /// @dev vault.scoreReveal() calls FHE.publishDecryptResult() which verifies
    ///      the Threshold Network ECDSA signature before accepting the plaintext.
    ///      If the signature is invalid, the tx reverts — no need for extra trust.
    function scoreBatch(
        uint256         roundId,
        RevealInput[]   calldata reveals
    ) external onlyOwner nonReentrant {
        if (reveals.length == 0)                   revert EmptyParticipantList();
        if (reveals.length > MAX_SCORE_BATCH)      revert BatchTooLarge(reveals.length, MAX_SCORE_BATCH);

        IFhenixForecast.Round memory round = roundManager.getRound(roundId);
        if (round.status != IFhenixForecast.RoundStatus.Revealing)
            revert RoundNotLocked(roundId);

        uint64 actualPrice = round.actualPrice;

        for (uint256 i = 0; i < reveals.length; i++) {
            RevealInput calldata r = reveals[i];

            // Verify Threshold Network signature and publish plaintext on-chain.
            // Reverts if signature is invalid.
            uint64 predictedPrice = vault.scoreReveal(
                roundId,
                r.user,
                r.plaintext,
                r.signature
            );

            // Score using ScoringLib
            IFhenixForecast.UserProfile memory profile = registry.getProfile(r.user);

            (
                uint256 errBps,
                uint256 base,
                uint256 bonus,
                uint256 total
            ) = ScoringLib.totalPoints(predictedPrice, actualPrice, profile.currentStreak);

            bool isWinner = total > roundWinnerPoints[roundId];
            if (isWinner) {
                roundWinner[roundId]       = r.user;
                roundWinnerPoints[roundId] = total;
            }

            registry.recordScore(r.user, roundId, total, base, isWinner);

            emit PointsAwarded(
                roundId,
                r.user,
                predictedPrice,
                actualPrice,
                errBps,
                base,
                bonus,
                total
            );
        }

        scoredCount[roundId] += reveals.length;
        emit ScoreBatchDone(roundId, scoredCount[roundId]);
    }

    // ─── Finalise ─────────────────────────────────────────────

    /// @notice Finalise a round after all participants are scored.
    function finaliseRound(uint256 roundId) external onlyOwner nonReentrant {
        IFhenixForecast.Round memory round = roundManager.getRound(roundId);
        require(
            scoredCount[roundId] >= round.participantCount,
            "Scorer: not all participants scored"
        );

        roundManager.markScored(roundId);

        emit RoundScored(roundId, roundWinner[roundId], roundWinnerPoints[roundId]);
    }

    // ─── Views ────────────────────────────────────────────────

    function remainingToAllow(uint256 roundId) external view returns (uint256) {
        IFhenixForecast.Round memory round = roundManager.getRound(roundId);
        uint256 already = allowedCount[roundId];
        return already >= round.participantCount ? 0 : round.participantCount - already;
    }

    function remainingToScore(uint256 roundId) external view returns (uint256) {
        IFhenixForecast.Round memory round = roundManager.getRound(roundId);
        uint256 already = scoredCount[roundId];
        return already >= round.participantCount ? 0 : round.participantCount - already;
    }
}
