// ─── Round types ──────────────────────────────────────────
export type RoundStatus = "open" | "locked" | "scoring" | "closed";

export interface Round {
  id: number;
  assetSymbol: string;       // "ETH/USDC"
  assetName: string;         // "Ethereum"
  unlockTimestamp: string;   // ISO 8601
  actualPrice: number | null;
  status: RoundStatus;
  participantCount: number;
  prizePool: number;         // USD
  createdAt: string;
}

// ─── Prediction types ─────────────────────────────────────
export interface Prediction {
  id: string;
  roundId: number;
  userAddress: string;
  userName?: string;
  txHash: string;
  revealedPrice: number | null;   // null until unlocked
  errorPct: number | null;        // null until scored
  pointsEarned: number | null;    // null until scored
  rank: number | null;
  submittedAt: string;
}

// ─── User types ───────────────────────────────────────────
export interface User {
  address: string;
  displayName: string;
  ensName?: string;
  avatarUrl?: string;
  totalPoints: number;
  globalRank: number;
  currentStreak: number;
  bestStreak: number;
  roundsEntered: number;
  roundsWon: number;
  avgAccuracyPct: number;   // lower is better (% error)
  joinedAt: string;
}

// ─── Leaderboard types ────────────────────────────────────
export interface LeaderboardEntry {
  rank: number;
  user: User;
  weeklyPoints: number;
  monthlyPoints: number;
  allTimePoints: number;
  streak: number;
  lastActive: string;
}

// ─── Activity / History ───────────────────────────────────
export interface PredictionHistory {
  roundId: number;
  asset: string;
  predictedPrice: number;
  actualPrice: number;
  errorPct: number;
  pointsEarned: number;
  rank: number;
  totalParticipants: number;
  date: string;
}

// ─── Scoring tier ─────────────────────────────────────────
export interface ScoringTier {
  label: string;
  maxErrorPct: number;
  points: number;
  color: string;
}

// ─── Wallet state ─────────────────────────────────────────
// Returned by useWallet() — backed by wagmi in production.
// displayAddress is ENS name when resolved, truncated address otherwise.
export interface WalletState {
  address: string | null;
  isConnected: boolean;
  displayAddress: string | null;
  chainId?: number;
  isReconnecting?: boolean;
}
