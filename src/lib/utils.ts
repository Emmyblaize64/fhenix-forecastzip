import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatDistanceToNow, format, isPast } from "date-fns";
import type { RoundStatus, ScoringTier } from "@/types";
import { SCORING_TIERS } from "@/data/mock";

// ─── Tailwind class merge ─────────────────────────────────
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ─── Address formatting ───────────────────────────────────
export function truncateAddress(address: string, chars = 4): string {
  if (!address) return "";
  return `${address.slice(0, chars + 2)}…${address.slice(-chars)}`;
}

// ─── Price formatting ─────────────────────────────────────
export function formatPrice(price: number, symbol?: string): string {
  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: price < 1 ? 4 : 2,
  }).format(price);
  return formatted;
}

export function formatPriceCompact(price: number): string {
  if (price >= 1000) {
    return `$${(price / 1000).toFixed(1)}k`;
  }
  return formatPrice(price);
}

// ─── Number formatting ────────────────────────────────────
export function formatPoints(points: number): string {
  return new Intl.NumberFormat("en-US").format(points);
}

export function formatCompactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

// ─── Error % formatting ───────────────────────────────────
export function formatErrorPct(pct: number): string {
  return `${pct.toFixed(2)}%`;
}

// ─── Time formatting ──────────────────────────────────────
export function formatTimeToUnlock(isoDate: string): string {
  if (isPast(new Date(isoDate))) return "Unlocked";
  return formatDistanceToNow(new Date(isoDate), { addSuffix: false });
}

export function formatDate(isoDate: string): string {
  return format(new Date(isoDate), "MMM d, yyyy");
}

export function formatDateTime(isoDate: string): string {
  return format(new Date(isoDate), "MMM d, yyyy HH:mm");
}

// ─── Status helpers ───────────────────────────────────────
export function getStatusLabel(status: RoundStatus): string {
  const labels: Record<RoundStatus, string> = {
    open:    "Open",
    locked:  "Locked",
    scoring: "Scoring",
    closed:  "Closed",
  };
  return labels[status];
}

export function getStatusColor(status: RoundStatus): string {
  const colors: Record<RoundStatus, string> = {
    open:    "text-[#05e7db]",
    locked:  "text-[#e05235]",
    scoring: "text-cyan-400",
    closed:  "text-muted-foreground",
  };
  return colors[status];
}

export function getStatusBg(status: RoundStatus): string {
  const bgs: Record<RoundStatus, string> = {
    open:    "state-unlocked",
    locked:  "state-locked",
    scoring: "state-pending",
    closed:  "bg-muted text-muted-foreground border border-border",
  };
  return bgs[status];
}

// ─── Scoring helpers ──────────────────────────────────────
export function getScoringTier(errorPct: number): ScoringTier {
  return (
    SCORING_TIERS.find((t) => errorPct <= t.maxErrorPct) ??
    SCORING_TIERS[SCORING_TIERS.length - 1]
  );
}

// ─── Rank formatting ──────────────────────────────────────
export function formatRank(rank: number): string {
  if (rank === 1) return "🥇";
  if (rank === 2) return "🥈";
  if (rank === 3) return "🥉";
  return `#${rank}`;
}

export function getRankOrdinal(rank: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = rank % 100;
  return rank + (s[(v - 20) % 10] || s[v] || s[0]);
}

// ─── Asset icon map ───────────────────────────────────────
export function getAssetEmoji(symbol: string): string {
  const map: Record<string, string> = {
    ETH:  "⟠",
    BTC:  "₿",
    SOL:  "◎",
    ARB:  "🔵",
    OP:   "🔴",
    LINK: "🔗",
    AVAX: "🔺",
  };
  const base = symbol.split("/")[0];
  return map[base] ?? "●";
}
