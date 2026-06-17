// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@fhenixprotocol/cofhe-contracts/FHE.sol";
import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./interfaces/IFhenixForecast.sol";
import "./RoundManager.sol";

// ─────────────────────────────────────────────────────────────
//  PredictionVault  (CoFHE version)
//
//  Stores FHE-encrypted price predictions as euint64 handles.
//  Uses the CoFHE two-phase decryption model:
//
//  PHASE 1 — submitPrediction() [user, during Open window]
//    • Accepts InEuint64 memory (not inEuint64 calldata — CoFHE uses PascalCase struct)
//    • Converts via FHE.asEuint64(inEuint64)
//    • Grants ACL: FHE.allowThis() + FHE.allowSender()
//
//  PHASE 2 — allowDecrypt() [operator, after oracle posts price]
//    • Calls FHE.allowPublic(ctHash) so ANY party can request decryption
//    • Emits PredictionDecryptAllowed with the euint64 handle value
//    • Off-chain: client calls cofheClient.decryptForTx(ctHash).withoutPermit()
//
//  PHASE 3 — scoreReveal() [called by Scorer with decrypt proof]
//    • Accepts (roundId, user, plaintext, signature) from decryptForTx result
//    • Calls FHE.publishDecryptResult(ctHash, plaintext, signature)
//    • Emits PredictionRevealed
//    • Returns plaintext to Scorer for scoring
//
//  Removed from old design:
//    ✗ FHE.decrypt()        — synchronous on-chain decrypt (does not exist in CoFHE)
//    ✗ FHE.sealoutput()     — replaced by decryptForView off-chain
//    ✗ Permissioned import  — package @fhenixprotocol/contracts removed
//    ✗ inEuint64 calldata   — renamed to InEuint64 memory in CoFHE
// ─────────────────────────────────────────────────────────────

contract PredictionVault is Ownable2Step, ReentrancyGuard, IFhenixForecast {

    // ─── State ────────────────────────────────────────────────

    address public scorer;
    RoundManager public immutable roundManager;

    /// @dev roundId → user → euint64 ciphertext handle.
    mapping(uint256 => mapping(address => euint64)) private _predictions;

    /// @dev roundId → user → has submitted.
    mapping(uint256 => mapping(address => bool)) public hasPredicted;

    /// @dev roundId → user → has been revealed (publishDecryptResult called).
    mapping(uint256 => mapping(address => bool)) public hasRevealed;

    /// @dev roundId → user → commitment hash for public auditability.
    mapping(uint256 => mapping(address => bytes32)) public commitments;

    /// @dev roundId → participant address list (for batch processing).
    mapping(uint256 => address[]) private _participants;

    // ─── Constructor ──────────────────────────────────────────

    constructor(address initialOwner, address roundManager_) Ownable2Step() {
        if (roundManager_ == address(0)) revert ZeroAddress();
        _transferOwnership(initialOwner);
        roundManager = RoundManager(roundManager_);
    }

    // ─── Modifiers ────────────────────────────────────────────

    modifier onlyScorer() {
        if (msg.sender != scorer) revert Unauthorized();
        _;
    }

    // ─── Admin ────────────────────────────────────────────────

    function setScorer(address scorer_) external onlyOwner {
        if (scorer_ == address(0)) revert ZeroAddress();
        scorer = scorer_;
    }

    // ─── Phase 1: Submit encrypted prediction ─────────────────

    /// @notice Submit an FHE-encrypted price prediction.
    ///
    /// @param roundId        Open round to predict for.
    /// @param encryptedPrice InEuint64 produced by @cofhe/sdk:
    ///                         const [enc] = await client
    ///                           .encryptInputs([Encryptable.uint64(priceInt)])
    ///                           .execute();
    ///                       Pass `enc` directly — the struct contains ctHash,
    ///                       securityZone, utype, and the ZKPoK signature.
    ///
    /// @dev InEuint64 is a struct (memory), NOT a primitive calldata type.
    ///      CoFHE renamed inEuint64 → InEuint64 and changed calldata → memory.
    function submitPrediction(
        uint256      roundId,
        InEuint64    memory encryptedPrice    // CoFHE: InEuint64 memory (PascalCase, memory)
    ) external nonReentrant {
        if (!roundManager.isRoundOpen(roundId))
            revert RoundNotOpen(roundId, IFhenixForecast.RoundStatus.Open);
        if (hasPredicted[roundId][msg.sender])
            revert AlreadySubmitted(roundId, msg.sender);

        // Convert InEuint64 → euint64 (ZKPoK verified on-chain by FHE.asEuint64)
        euint64 stored = FHE.asEuint64(encryptedPrice);
        _predictions[roundId][msg.sender] = stored;

        // ACL grants:
        //   allowThis  — vault retains access to pass handle to scorer later
        //   allowSender — user can call decryptForView to see their own prediction
        FHE.allowThis(stored);
        FHE.allowSender(stored);

        // Commitment for public auditability (does not reveal price)
        bytes32 commitment = keccak256(abi.encode(
            roundId,
            msg.sender,
            euint64.unwrap(stored)   // the ciphertext handle (not plaintext)
        ));
        commitments[roundId][msg.sender] = commitment;

        hasPredicted[roundId][msg.sender] = true;
        _participants[roundId].push(msg.sender);
        roundManager.incrementParticipant(roundId);

        emit PredictionSubmitted(roundId, msg.sender, commitment);
    }

    // ─── Phase 2: Allow public decryption ─────────────────────

    /// @notice Mark a user's prediction ciphertext as publicly decryptable.
    ///         Called by the Scorer (or operator) after the oracle posts the
    ///         settlement price. The off-chain keeper then calls:
    ///           client.decryptForTx(ctHash).withoutPermit().execute()
    ///         and passes the result to scoreReveal().
    ///
    /// @return ctHashValue The euint64 handle as uint256, so the caller can
    ///                     emit it and off-chain watchers know which handle to decrypt.
    function allowDecrypt(uint256 roundId, address user)
        external
        onlyScorer
        returns (uint256 ctHashValue)
    {
        if (!hasPredicted[roundId][user]) revert NoPredictionFound(roundId, user);
        if (hasRevealed[roundId][user])   revert PredictionAlreadyRevealed(roundId, user);

        euint64 ct = _predictions[roundId][user];

        // allowPublic: any party may now request decryption from the Threshold Network
        FHE.allowPublic(ct);

        ctHashValue = euint64.unwrap(ct);
        emit PredictionDecryptAllowed(roundId, user, ctHashValue);
    }

    // ─── Phase 3: Publish decrypt result + score ──────────────

    /// @notice Called by Scorer with the output of decryptForTx.
    ///         Verifies the Threshold Network signature and publishes
    ///         the plaintext on-chain via FHE.publishDecryptResult.
    ///
    /// @param roundId    The round being scored.
    /// @param user       The predictor whose ciphertext is being revealed.
    /// @param plaintext  Decrypted price (bigint from decryptForTx).
    /// @param signature  Threshold Network signature from decryptForTx.
    ///
    /// @return predictedPrice The verified plaintext for use in scoring.
    function scoreReveal(
        uint256         roundId,
        address         user,
        uint64          plaintext,
        bytes calldata  signature
    ) external onlyScorer returns (uint64 predictedPrice) {
        if (!hasPredicted[roundId][user])   revert NoPredictionFound(roundId, user);
        if (hasRevealed[roundId][user])     revert PredictionAlreadyRevealed(roundId, user);

        euint64 ct = _predictions[roundId][user];

        // publishDecryptResult: verifies the Threshold Network ECDSA signature
        // and stores the plaintext result on-chain for getDecryptResultSafe().
        FHE.publishDecryptResult(ct, plaintext, signature);

        hasRevealed[roundId][user] = true;
        predictedPrice = plaintext;

        emit PredictionRevealed(roundId, user, plaintext);
    }

    // ─── Views ────────────────────────────────────────────────

    function getParticipants(uint256 roundId) external view returns (address[] memory) {
        return _participants[roundId];
    }

    function participantCount(uint256 roundId) external view returns (uint256) {
        return _participants[roundId].length;
    }

    /// @notice Returns the euint64 handle for a prediction (handle only, not plaintext).
    ///         Off-chain: call client.decryptForView(ctHash, FheTypes.Uint64) for UI display.
    function getPredictionHandle(uint256 roundId, address user)
        external
        view
        returns (uint256 ctHashValue)
    {
        if (!hasPredicted[roundId][user]) revert NoPredictionFound(roundId, user);
        return euint64.unwrap(_predictions[roundId][user]);
    }
}
