/**
 * contracts.ts  (CoFHE version)
 *
 * Frontend bindings for the Fhenix Forecast smart contracts.
 * Uses wagmi v2 hooks throughout. Import these in page/component files.
 *
 * Environment variables required in .env.local:
 *   NEXT_PUBLIC_ROUND_MANAGER_ADDRESS
 *   NEXT_PUBLIC_PREDICTION_VAULT_ADDRESS
 *   NEXT_PUBLIC_SCORER_ADDRESS
 *   NEXT_PUBLIC_SCORE_REGISTRY_ADDRESS
 *   NEXT_PUBLIC_WC_PROJECT_ID
 *
 * CoFHE migration notes:
 *   - chainId pinning changed from the retired Fhenix Helium testnet
 *     to standard Sepolia (default target network for CoFHE)
 *   - useSubmitPrediction now takes an InEuint64 struct produced by
 *     @cofhe/sdk's encryptInputs(), not a raw { data: bytes } shape
 *   - revealPrediction() removed entirely from the public hook surface;
 *     reveal/score is a two-phase operator flow (allowBatch + scoreBatch),
 *     not something the end user's wallet calls — see useRoundReveal hooks
 *     at the bottom for admin/keeper tooling
 */

"use client";

import {
  useReadContract,
  useWriteContract,
  useWatchContractEvent,
  useWaitForTransactionReceipt,
} from "wagmi";
import { sepolia } from "./wagmi";

// ─── Contract addresses ───────────────────────────────────────
export const CONTRACT_ADDRESSES = {
  RoundManager:    (process.env.NEXT_PUBLIC_ROUND_MANAGER_ADDRESS    ?? "0x") as `0x${string}`,
  PredictionVault: (process.env.NEXT_PUBLIC_PREDICTION_VAULT_ADDRESS ?? "0x") as `0x${string}`,
  Scorer:          (process.env.NEXT_PUBLIC_SCORER_ADDRESS            ?? "0x") as `0x${string}`,
  ScoreRegistry:   (process.env.NEXT_PUBLIC_SCORE_REGISTRY_ADDRESS   ?? "0x") as `0x${string}`,
} as const;

/// Network all reads/writes target. Change to arbitrumSepolia if you
/// deployed there instead — see contracts/deployments/<network>.json.
const TARGET_CHAIN_ID = sepolia.id;

/**
 * Returns true only when the address env var is set to a real 42-char hex address.
 * Prevents wagmi from calling the zero address when contracts aren't deployed yet.
 */
export function isContractConfigured(addr: string): addr is `0x${string}` {
  return addr !== "0x" && addr.startsWith("0x") && addr.length === 42;
}

// ─── Minimal ABIs (human-readable) ────────────────────────────
// Full ABIs live in contracts/src/abis/index.ts — these are
// the subsets actually used by the frontend.

const ROUND_MANAGER_ABI = [
  "function roundCount() view returns (uint256)",
  "function getRound(uint256 roundId) view returns (tuple(uint256 id, string assetSymbol, uint64 submissionDeadline, uint64 unlockTimestamp, uint64 actualPrice, address oracle, uint8 status, uint32 participantCount, bool scored))",
  "function getRounds(uint256 offset, uint256 limit) view returns (tuple(uint256 id, string assetSymbol, uint64 submissionDeadline, uint64 unlockTimestamp, uint64 actualPrice, address oracle, uint8 status, uint32 participantCount, bool scored)[])",
  "function isRoundOpen(uint256 roundId) view returns (bool)",
  "event RoundCreated(uint256 indexed roundId, string assetSymbol, uint64 submissionDeadline, uint64 unlockTimestamp, address indexed oracle)",
  "event RoundRevealing(uint256 indexed roundId, uint64 actualPrice)",
  "event RoundClosed(uint256 indexed roundId)",
] as const;

const PREDICTION_VAULT_ABI = [
  "function hasPredicted(uint256 roundId, address user) view returns (bool)",
  "function hasRevealed(uint256 roundId, address user) view returns (bool)",
  "function participantCount(uint256 roundId) view returns (uint256)",
  "function getParticipants(uint256 roundId) view returns (address[])",
  "function getPredictionHandle(uint256 roundId, address user) view returns (uint256)",
  // InEuint64 struct shape produced by @cofhe/sdk encryptInputs()
  "function submitPrediction(uint256 roundId, tuple(uint256 ctHash, int32 securityZone, uint8 utype, bytes signature) encryptedPrice)",
  "event PredictionSubmitted(uint256 indexed roundId, address indexed user, bytes32 commitmentHash)",
  "event PredictionDecryptAllowed(uint256 indexed roundId, address indexed user, uint256 ctHash)",
  "event PredictionRevealed(uint256 indexed roundId, address indexed user, uint64 predictedPrice)",
] as const;

const SCORE_REGISTRY_ABI = [
  "function getProfile(address user) view returns (tuple(address wallet, uint256 totalPoints, uint32 roundsEntered, uint32 roundsWon, uint32 currentStreak, uint32 bestStreak, uint64 lastRoundId))",
  "function getRank(address user) view returns (uint256)",
  "function getLeaderboard(uint256 offset, uint256 limit) view returns (tuple(address wallet, uint256 totalPoints, uint32 currentStreak, uint32 roundsEntered, uint32 rank)[])",
  "function leaderboardSize() view returns (uint256)",
  "function getProfiles(address[] users) view returns (tuple(address wallet, uint256 totalPoints, uint32 roundsEntered, uint32 roundsWon, uint32 currentStreak, uint32 bestStreak, uint64 lastRoundId)[])",
  "event ProfileUpdated(address indexed user, uint256 newTotalPoints, uint32 newStreak)",
] as const;

const SCORER_ABI = [
  "function allowedCount(uint256 roundId) view returns (uint256)",
  "function scoredCount(uint256 roundId) view returns (uint256)",
  "function roundWinner(uint256 roundId) view returns (address)",
  "function remainingToAllow(uint256 roundId) view returns (uint256)",
  "function remainingToScore(uint256 roundId) view returns (uint256)",
  "function allowBatch(uint256 roundId, address[] participants)",
  "function scoreBatch(uint256 roundId, tuple(address user, uint64 plaintext, bytes signature)[] reveals)",
  "function finaliseRound(uint256 roundId)",
  "event PointsAwarded(uint256 indexed roundId, address indexed user, uint64 predictedPrice, uint64 actualPrice, uint256 errorBps, uint256 basePoints, uint256 streakBonus, uint256 totalPoints)",
  "event RoundScored(uint256 indexed roundId, address indexed winner, uint256 winnerPoints)",
] as const;

// ─── RoundManager hooks ───────────────────────────────────────

export function useRoundCount() {
  return useReadContract({
    address: CONTRACT_ADDRESSES.RoundManager,
    abi: ROUND_MANAGER_ABI,
    functionName: "roundCount",
    chainId: TARGET_CHAIN_ID,
    query: { enabled: isContractConfigured(CONTRACT_ADDRESSES.RoundManager) },
  });
}

export function useRound(roundId: bigint | undefined) {
  return useReadContract({
    address: CONTRACT_ADDRESSES.RoundManager,
    abi: ROUND_MANAGER_ABI,
    functionName: "getRound",
    args: roundId ? [roundId] : undefined,
    query: {
      enabled:
        roundId !== undefined &&
        isContractConfigured(CONTRACT_ADDRESSES.RoundManager),
    },
    chainId: TARGET_CHAIN_ID,
  });
}

export function useRounds(offset: bigint, limit: bigint) {
  return useReadContract({
    address: CONTRACT_ADDRESSES.RoundManager,
    abi: ROUND_MANAGER_ABI,
    functionName: "getRounds",
    args: [offset, limit],
    chainId: TARGET_CHAIN_ID,
    query: { enabled: isContractConfigured(CONTRACT_ADDRESSES.RoundManager) },
  });
}

export function useIsRoundOpen(roundId: bigint | undefined) {
  return useReadContract({
    address: CONTRACT_ADDRESSES.RoundManager,
    abi: ROUND_MANAGER_ABI,
    functionName: "isRoundOpen",
    args: roundId ? [roundId] : undefined,
    query: {
      enabled:
        roundId !== undefined &&
        isContractConfigured(CONTRACT_ADDRESSES.RoundManager),
    },
    chainId: TARGET_CHAIN_ID,
  });
}

export function useWatchRoundCreated(
  onLog: (roundId: bigint, asset: string) => void
) {
  return useWatchContractEvent({
    address: CONTRACT_ADDRESSES.RoundManager,
    abi: ROUND_MANAGER_ABI,
    eventName: "RoundCreated",
    chainId: TARGET_CHAIN_ID,
    enabled: isContractConfigured(CONTRACT_ADDRESSES.RoundManager),
    onLogs(logs) {
      logs.forEach((l: any) => onLog(l.args.roundId, l.args.assetSymbol));
    },
  });
}

// ─── PredictionVault hooks ────────────────────────────────────

export function useHasPredicted(
  roundId: bigint | undefined,
  userAddress: `0x${string}` | undefined
) {
  return useReadContract({
    address: CONTRACT_ADDRESSES.PredictionVault,
    abi: PREDICTION_VAULT_ABI,
    functionName: "hasPredicted",
    args: roundId && userAddress ? [roundId, userAddress] : undefined,
    query: {
      enabled:
        Boolean(roundId && userAddress) &&
        isContractConfigured(CONTRACT_ADDRESSES.PredictionVault),
    },
    chainId: TARGET_CHAIN_ID,
  });
}

export function useParticipantCount(roundId: bigint | undefined) {
  return useReadContract({
    address: CONTRACT_ADDRESSES.PredictionVault,
    abi: PREDICTION_VAULT_ABI,
    functionName: "participantCount",
    args: roundId ? [roundId] : undefined,
    query: {
      enabled:
        roundId !== undefined &&
        isContractConfigured(CONTRACT_ADDRESSES.PredictionVault),
    },
    chainId: TARGET_CHAIN_ID,
  });
}

/**
 * The CoFHE InEuint64 input shape, exactly as returned by
 * @cofhe/sdk's encryptInputs(). Pass this object directly into
 * useSubmitPrediction().submit() — do not reshape it.
 */
export interface InEuint64Input {
  ctHash: bigint;
  securityZone: number;
  utype: number;
  signature: `0x${string}`;
}

/**
 * useSubmitPrediction
 *
 * Returns a write function that accepts a pre-encrypted price produced
 * by @cofhe/sdk. The encryption must happen client-side before calling
 * submit() — never send a raw plaintext price to this hook.
 *
 *   import { Encryptable } from "@cofhe/sdk";
 *   import { useCofheClient } from "@/hooks/useCofheClient";
 *
 *   const { client } = useCofheClient();
 *   const priceInt = BigInt(Math.round(price * 1_000_000)); // 6-decimal fixed point
 *   const [encryptedPrice] = await client
 *     .encryptInputs([Encryptable.uint64(priceInt)])
 *     .execute();
 *
 *   submit(roundId, encryptedPrice);
 */
export function useSubmitPrediction() {
  const { writeContract, data: hash, isPending, error } = useWriteContract();

  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  function submit(roundId: bigint, encryptedPrice: InEuint64Input) {
    writeContract({
      address: CONTRACT_ADDRESSES.PredictionVault,
      abi: PREDICTION_VAULT_ABI,
      functionName: "submitPrediction",
      args: [roundId, encryptedPrice],
      chainId: TARGET_CHAIN_ID,
    });
  }

  return { submit, hash, isPending, isConfirming, isSuccess, error };
}

export function useWatchPredictionRevealed(
  roundId: bigint | undefined,
  userAddress: `0x${string}` | undefined,
  onLog: (predictedPrice: bigint) => void
) {
  return useWatchContractEvent({
    address: CONTRACT_ADDRESSES.PredictionVault,
    abi: PREDICTION_VAULT_ABI,
    eventName: "PredictionRevealed",
    chainId: TARGET_CHAIN_ID,
    enabled: isContractConfigured(CONTRACT_ADDRESSES.PredictionVault),
    onLogs(logs) {
      logs
        .filter((l: any) =>
          (roundId === undefined || l.args.roundId === roundId) &&
          l.args.user?.toLowerCase() === userAddress?.toLowerCase()
        )
        .forEach((l: any) => onLog(l.args.predictedPrice));
    },
  });
}

// ─── ScoreRegistry hooks ──────────────────────────────────────

export function useUserProfile(address: `0x${string}` | undefined) {
  return useReadContract({
    address: CONTRACT_ADDRESSES.ScoreRegistry,
    abi: SCORE_REGISTRY_ABI,
    functionName: "getProfile",
    args: address ? [address] : undefined,
    query: {
      enabled:
        Boolean(address) &&
        isContractConfigured(CONTRACT_ADDRESSES.ScoreRegistry),
    },
    chainId: TARGET_CHAIN_ID,
  });
}

export function useUserRank(address: `0x${string}` | undefined) {
  return useReadContract({
    address: CONTRACT_ADDRESSES.ScoreRegistry,
    abi: SCORE_REGISTRY_ABI,
    functionName: "getRank",
    args: address ? [address] : undefined,
    query: {
      enabled:
        Boolean(address) &&
        isContractConfigured(CONTRACT_ADDRESSES.ScoreRegistry),
    },
    chainId: TARGET_CHAIN_ID,
  });
}

export function useLeaderboard(offset: bigint, limit: bigint) {
  return useReadContract({
    address: CONTRACT_ADDRESSES.ScoreRegistry,
    abi: SCORE_REGISTRY_ABI,
    functionName: "getLeaderboard",
    args: [offset, limit],
    chainId: TARGET_CHAIN_ID,
    query: { enabled: isContractConfigured(CONTRACT_ADDRESSES.ScoreRegistry) },
  });
}

export function useLeaderboardSize() {
  return useReadContract({
    address: CONTRACT_ADDRESSES.ScoreRegistry,
    abi: SCORE_REGISTRY_ABI,
    functionName: "leaderboardSize",
    chainId: TARGET_CHAIN_ID,
    query: { enabled: isContractConfigured(CONTRACT_ADDRESSES.ScoreRegistry) },
  });
}

export function useWatchPointsAwarded(
  address: `0x${string}` | undefined,
  onLog: (points: bigint) => void
) {
  return useWatchContractEvent({
    address: CONTRACT_ADDRESSES.Scorer,
    abi: SCORER_ABI,
    eventName: "PointsAwarded",
    chainId: TARGET_CHAIN_ID,
    enabled: isContractConfigured(CONTRACT_ADDRESSES.Scorer),
    onLogs(logs) {
      logs
        .filter((l: any) => l.args.user?.toLowerCase() === address?.toLowerCase())
        .forEach((l: any) => onLog(l.args.totalPoints));
    },
  });
}

// ─── Scorer hooks ─────────────────────────────────────────────

export function useRoundWinner(roundId: bigint | undefined) {
  return useReadContract({
    address: CONTRACT_ADDRESSES.Scorer,
    abi: SCORER_ABI,
    functionName: "roundWinner",
    args: roundId ? [roundId] : undefined,
    query: {
      enabled:
        roundId !== undefined && isContractConfigured(CONTRACT_ADDRESSES.Scorer),
    },
    chainId: TARGET_CHAIN_ID,
  });
}

export function useRemainingToAllow(roundId: bigint | undefined) {
  return useReadContract({
    address: CONTRACT_ADDRESSES.Scorer,
    abi: SCORER_ABI,
    functionName: "remainingToAllow",
    args: roundId ? [roundId] : undefined,
    query: {
      enabled:
        roundId !== undefined && isContractConfigured(CONTRACT_ADDRESSES.Scorer),
    },
    chainId: TARGET_CHAIN_ID,
  });
}

export function useRemainingToScore(roundId: bigint | undefined) {
  return useReadContract({
    address: CONTRACT_ADDRESSES.Scorer,
    abi: SCORER_ABI,
    functionName: "remainingToScore",
    args: roundId ? [roundId] : undefined,
    query: {
      enabled:
        roundId !== undefined && isContractConfigured(CONTRACT_ADDRESSES.Scorer),
    },
    chainId: TARGET_CHAIN_ID,
  });
}

// ─── Admin/keeper hooks (operator-only — gate behind an admin route) ──

/**
 * useAllowBatch — Phase A of settlement.
 * Operator calls this after the oracle posts the settlement price
 * (RoundManager.submitResult), to mark each participant's ciphertext
 * as publicly decryptable via FHE.allowPublic().
 */
export function useAllowBatch() {
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  function allowBatch(roundId: bigint, participants: `0x${string}`[]) {
    writeContract({
      address: CONTRACT_ADDRESSES.Scorer,
      abi: SCORER_ABI,
      functionName: "allowBatch",
      args: [roundId, participants],
      chainId: TARGET_CHAIN_ID,
    });
  }

  return { allowBatch, hash, isPending, isConfirming, isSuccess, error };
}

/**
 * useScoreBatch — Phase B of settlement.
 * Operator submits off-chain decryptForTx() results (plaintext + Threshold
 * Network signature) for verification and scoring on-chain.
 */
export function useScoreBatch() {
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  interface RevealInput {
    user: `0x${string}`;
    plaintext: bigint;
    signature: `0x${string}`;
  }

  function scoreBatch(roundId: bigint, reveals: RevealInput[]) {
    writeContract({
      address: CONTRACT_ADDRESSES.Scorer,
      abi: SCORER_ABI,
      functionName: "scoreBatch",
      args: [roundId, reveals],
      chainId: TARGET_CHAIN_ID,
    });
  }

  return { scoreBatch, hash, isPending, isConfirming, isSuccess, error };
}

export function useFinaliseRound() {
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  function finaliseRound(roundId: bigint) {
    writeContract({
      address: CONTRACT_ADDRESSES.Scorer,
      abi: SCORER_ABI,
      functionName: "finaliseRound",
      args: [roundId],
      chainId: TARGET_CHAIN_ID,
    });
  }

  return { finaliseRound, hash, isPending, isConfirming, isSuccess, error };
}
