/**
 * roundUtils.ts
 *
 * Adapts on-chain contract tuples to the frontend UI types.
 * All price values from the contract use uint64 with 6-decimal fixed-point:
 *   $3,000.50 → 3_000_500_000
 *
 * RoundStatus enum (matches IFhenixForecast.sol):
 *   0 = Open  1 = Locked  2 = Revealing  3 = Scoring (reserved)  4 = Closed
 */

import { truncateAddress } from "@/lib/utils";
import type { Round, User, LeaderboardEntry } from "@/types";

// ─── Contract tuple shapes (as returned by wagmi) ─────────────

export type ContractRound = {
  id: bigint;
  assetSymbol: string;
  submissionDeadline: bigint;
  unlockTimestamp: bigint;
  actualPrice: bigint;
  oracle: `0x${string}`;
  status: number;
  participantCount: number;
  scored: boolean;
};

export type ContractLeaderboardEntry = {
  wallet: `0x${string}`;
  totalPoints: bigint;
  currentStreak: number;
  roundsEntered: number;
  rank: number;
};

export type ContractProfile = {
  wallet: `0x${string}`;
  totalPoints: bigint;
  roundsEntered: number;
  roundsWon: number;
  currentStreak: number;
  bestStreak: number;
  lastRoundId: bigint;
};

// ─── Asset name lookup ─────────────────────────────────────────

const ASSET_NAMES: Record<string, string> = {
  "ETH/USDC": "Ethereum",
  "BTC/USDC": "Bitcoin",
  "SOL/USDC": "Solana",
  "ARB/USDC": "Arbitrum",
  "OP/USDC": "Optimism",
  "LINK/USDC": "Chainlink",
  "AVAX/USDC": "Avalanche",
  "MATIC/USDC": "Polygon",
  "UNI/USDC": "Uniswap",
  "AAVE/USDC": "Aave",
  "MKR/USDC": "Maker",
  "CRV/USDC": "Curve",
};

// ─── Status mapping ────────────────────────────────────────────

const ROUND_STATUS_MAP: Record<number, Round["status"]> = {
  0: "open",
  1: "locked",
  2: "scoring",  // Revealing state (CoFHE two-phase)
  3: "scoring",  // Scoring (reserved, unused in current contracts)
  4: "closed",
};

// ─── Adapters ──────────────────────────────────────────────────

/**
 * Convert a single on-chain Round tuple to the UI Round shape.
 * Fields not tracked by the contract (prizePool, createdAt) are
 * set to sensible defaults.
 */
export function adaptContractRound(r: ContractRound): Round {
  const unlockTs = Number(r.unlockTimestamp);
  const actualPriceRaw = Number(r.actualPrice);
  const symbol = r.assetSymbol;
  const baseAsset = symbol.split("/")[0];

  return {
    id: Number(r.id),
    assetSymbol: symbol,
    assetName: ASSET_NAMES[symbol] ?? baseAsset,
    unlockTimestamp: new Date(unlockTs * 1000).toISOString(),
    actualPrice: actualPriceRaw > 0 ? actualPriceRaw / 1_000_000 : null,
    status: ROUND_STATUS_MAP[r.status] ?? "closed",
    participantCount: Number(r.participantCount),
    prizePool: 0, // Not tracked on-chain
    createdAt: new Date((unlockTs - 86_400) * 1000).toISOString(), // approx
  };
}

/**
 * Convert a readonly array of on-chain Round tuples.
 * Returns [] if input is undefined (contracts not deployed yet).
 */
export function adaptContractRounds(
  rounds: readonly ContractRound[] | undefined
): Round[] {
  if (!rounds) return [];
  return Array.from(rounds).map(adaptContractRound);
}

/**
 * Convert an on-chain leaderboard entry to the UI LeaderboardEntry shape.
 * Fields not tracked by the leaderboard endpoint (bestStreak, roundsWon,
 * weeklyPoints, monthlyPoints, lastActive, avgAccuracyPct) are zero/empty
 * — they are not available from getLeaderboard() without additional per-user calls.
 */
export function adaptContractLeaderboard(
  entries: readonly ContractLeaderboardEntry[] | undefined
): LeaderboardEntry[] {
  if (!entries) return [];
  return Array.from(entries).map((e, idx) => {
    const user: User = {
      address: e.wallet,
      displayName: truncateAddress(e.wallet, 6),
      totalPoints: Number(e.totalPoints),
      globalRank: Number(e.rank) || idx + 1,
      currentStreak: Number(e.currentStreak),
      bestStreak: Number(e.currentStreak), // leaderboard endpoint only returns currentStreak
      roundsEntered: Number(e.roundsEntered),
      roundsWon: 0, // not returned by getLeaderboard()
      avgAccuracyPct: 0, // not tracked on-chain
      joinedAt: new Date(0).toISOString(),
    };
    return {
      rank: Number(e.rank) || idx + 1,
      user,
      weeklyPoints: 0,   // not tracked on-chain
      monthlyPoints: 0,  // not tracked on-chain
      allTimePoints: Number(e.totalPoints),
      streak: Number(e.currentStreak),
      lastActive: new Date(0).toISOString(),
    };
  });
}

/**
 * Convert an on-chain UserProfile to the UI User shape.
 * Requires a separate getRank() call for globalRank (pass 0 as default).
 */
export function adaptContractProfile(
  p: ContractProfile,
  rank: number = 0
): User {
  return {
    address: p.wallet,
    displayName: truncateAddress(p.wallet, 6),
    totalPoints: Number(p.totalPoints),
    globalRank: rank,
    currentStreak: Number(p.currentStreak),
    bestStreak: Number(p.bestStreak),
    roundsEntered: Number(p.roundsEntered),
    roundsWon: Number(p.roundsWon),
    avgAccuracyPct: 0, // not tracked on-chain
    joinedAt: new Date(0).toISOString(),
  };
}
