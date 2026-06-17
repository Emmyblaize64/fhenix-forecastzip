// ─────────────────────────────────────────────────────────────
//  Fhenix Forecast — Contract ABIs (CoFHE version)
//
//  Import these into the Next.js frontend via:
//    import { RoundManagerABI, PredictionVaultABI, ... } from "@/lib/abis"
//
//  These are manually maintained and kept in sync with the
//  Solidity source. After any ABI-breaking contract change,
//  regenerate by running:
//    npx hardhat compile
//    # then copy artifacts/contracts/XYZ.sol/XYZ.json → abi array here
//
//  CoFHE migration notes:
//    - RoundStatus enum gained a "Revealing" state (Open, Locked,
//      Revealing, Scoring is removed — replaced by Revealing, Closed)
//    - PredictionVault.submitPrediction takes InEuint64 (struct), not
//      the old inEuint64 calldata primitive
//    - PredictionVault.revealPrediction() removed — replaced by
//      allowDecrypt() + scoreReveal() two-phase flow
//    - Scorer.scoreRound() removed — replaced by allowBatch() + scoreBatch()
// ─────────────────────────────────────────────────────────────

export const RoundManagerABI = [
  // ── Events ──────────────────────────────────────────────────
  "event RoundCreated(uint256 indexed roundId, string assetSymbol, uint64 submissionDeadline, uint64 unlockTimestamp, address indexed oracle)",
  "event RoundLocked(uint256 indexed roundId)",
  "event RoundRevealing(uint256 indexed roundId, uint64 actualPrice)",
  "event RoundClosed(uint256 indexed roundId)",

  // ── Read ────────────────────────────────────────────────────
  "function roundCount() view returns (uint256)",
  "function scorer() view returns (address)",
  "function maxParticipants() view returns (uint32)",
  "function getRound(uint256 roundId) view returns (tuple(uint256 id, string assetSymbol, uint64 submissionDeadline, uint64 unlockTimestamp, uint64 actualPrice, address oracle, uint8 status, uint32 participantCount, bool scored))",
  "function getRounds(uint256 offset, uint256 limit) view returns (tuple(uint256 id, string assetSymbol, uint64 submissionDeadline, uint64 unlockTimestamp, uint64 actualPrice, address oracle, uint8 status, uint32 participantCount, bool scored)[])",
  "function isRoundOpen(uint256 roundId) view returns (bool)",
  "function getActualPrice(uint256 roundId) view returns (uint64)",

  // ── Write (owner) ────────────────────────────────────────────
  "function createRound(string assetSymbol, uint64 submissionDeadline, uint64 unlockTimestamp, address oracle) returns (uint256)",
  "function lockRound(uint256 roundId)",
  "function setScorer(address scorer_)",
  "function setMaxParticipants(uint32 max)",
  "function pause()",
  "function unpause()",

  // ── Write (oracle) ────────────────────────────────────────────
  // Transitions round to RoundStatus.Revealing (was "Scoring" pre-CoFHE)
  "function submitResult(uint256 roundId, uint64 actualPrice)",
] as const;

// ─────────────────────────────────────────────────────────────
//  RoundStatus enum (frontend reference — matches IFhenixForecast.sol):
//    0 = Open       1 = Locked      2 = Revealing
//    3 = Scoring     4 = Closed
//  NOTE: "Scoring" (3) is reserved but unused by current contracts;
//  Scorer transitions Revealing (2) directly to Closed (4) via markScored().
// ─────────────────────────────────────────────────────────────

export const PredictionVaultABI = [
  // ── Events ──────────────────────────────────────────────────
  "event PredictionSubmitted(uint256 indexed roundId, address indexed user, bytes32 commitmentHash)",
  "event PredictionDecryptAllowed(uint256 indexed roundId, address indexed user, uint256 ctHash)",
  "event PredictionRevealed(uint256 indexed roundId, address indexed user, uint64 predictedPrice)",

  // ── Read ────────────────────────────────────────────────────
  "function scorer() view returns (address)",
  "function roundManager() view returns (address)",
  "function hasPredicted(uint256 roundId, address user) view returns (bool)",
  "function hasRevealed(uint256 roundId, address user) view returns (bool)",
  "function commitments(uint256 roundId, address user) view returns (bytes32)",
  "function getParticipants(uint256 roundId) view returns (address[])",
  "function participantCount(uint256 roundId) view returns (uint256)",
  "function getPredictionHandle(uint256 roundId, address user) view returns (uint256)",

  // ── Write (user) ────────────────────────────────────────────
  // InEuint64 is a CoFHE struct: { ctHash, securityZone, utype, signature }
  // Produced client-side via:
  //   const [enc] = await client.encryptInputs([Encryptable.uint64(priceInt)]).execute();
  "function submitPrediction(uint256 roundId, tuple(uint256 ctHash, int32 securityZone, uint8 utype, bytes signature) encryptedPrice)",

  // ── Write (scorer) — Phase A: mark ciphertext publicly decryptable ──
  "function allowDecrypt(uint256 roundId, address user) returns (uint256 ctHashValue)",

  // ── Write (scorer) — Phase B: publish verified plaintext + score ────
  "function scoreReveal(uint256 roundId, address user, uint64 plaintext, bytes signature) returns (uint64)",

  "function setScorer(address scorer_)",
] as const;

// ─────────────────────────────────────────────────────────────

export const ScorerABI = [
  // ── Events ──────────────────────────────────────────────────
  "event PointsAwarded(uint256 indexed roundId, address indexed user, uint64 predictedPrice, uint64 actualPrice, uint256 errorBps, uint256 basePoints, uint256 streakBonus, uint256 totalPoints)",
  "event RoundScored(uint256 indexed roundId, address indexed winner, uint256 winnerPoints)",
  "event AllowBatchDone(uint256 indexed roundId, uint256 batchEnd)",
  "event ScoreBatchDone(uint256 indexed roundId, uint256 batchEnd)",

  // ── Read ────────────────────────────────────────────────────
  "function MAX_ALLOW_BATCH() view returns (uint256)",
  "function MAX_SCORE_BATCH() view returns (uint256)",
  "function roundManager() view returns (address)",
  "function vault() view returns (address)",
  "function registry() view returns (address)",
  "function allowedCount(uint256 roundId) view returns (uint256)",
  "function scoredCount(uint256 roundId) view returns (uint256)",
  "function roundWinner(uint256 roundId) view returns (address)",
  "function roundWinnerPoints(uint256 roundId) view returns (uint256)",
  "function remainingToAllow(uint256 roundId) view returns (uint256)",
  "function remainingToScore(uint256 roundId) view returns (uint256)",

  // ── Write (owner) — Phase A: allow public decryption for a batch ────
  "function allowBatch(uint256 roundId, address[] participants)",

  // ── Write (owner) — Phase B: submit decrypted+signed reveals, score ──
  // RevealInput[] = { address user, uint64 plaintext, bytes signature }[]
  // Each entry comes from: client.decryptForTx(ctHash).withoutPermit().execute()
  "function scoreBatch(uint256 roundId, tuple(address user, uint64 plaintext, bytes signature)[] reveals)",

  "function finaliseRound(uint256 roundId)",
] as const;

// ─────────────────────────────────────────────────────────────

export const ScoreRegistryABI = [
  // ── Events ──────────────────────────────────────────────────
  "event ProfileUpdated(address indexed user, uint256 newTotalPoints, uint32 newStreak)",

  // ── Read ────────────────────────────────────────────────────
  "function scorer() view returns (address)",
  "function getProfile(address user) view returns (tuple(address wallet, uint256 totalPoints, uint32 roundsEntered, uint32 roundsWon, uint32 currentStreak, uint32 bestStreak, uint64 lastRoundId))",
  "function getRank(address user) view returns (uint256)",
  "function getLeaderboard(uint256 offset, uint256 limit) view returns (tuple(address wallet, uint256 totalPoints, uint32 currentStreak, uint32 roundsEntered, uint32 rank)[])",
  "function leaderboardSize() view returns (uint256)",
  "function getProfiles(address[] users) view returns (tuple(address wallet, uint256 totalPoints, uint32 roundsEntered, uint32 roundsWon, uint32 currentStreak, uint32 bestStreak, uint64 lastRoundId)[])",

  // ── Write (scorer) ───────────────────────────────────────────
  "function recordScore(address user, uint256 roundId, uint256 pointsEarned, uint256 basePoints_, bool isWinner)",
  "function setScorer(address scorer_)",
] as const;
