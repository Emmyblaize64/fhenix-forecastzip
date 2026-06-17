"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronUp, ChevronDown, Flame, Trophy, Medal } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn, formatPoints, truncateAddress, getRankOrdinal } from "@/lib/utils";
import type { LeaderboardEntry } from "@/types";

type SortKey = "allTimePoints" | "weeklyPoints" | "monthlyPoints" | "streak";
type SortDir = "asc" | "desc";

interface LeaderboardTableProps {
  entries: LeaderboardEntry[];
  highlightAddress?: string;
  showPeriodToggle?: boolean;
}

function RankCell({ rank }: { rank: number }) {
  if (rank === 1) return (
    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-yellow-500/15 border border-yellow-500/30">
      <Trophy className="h-4 w-4 text-yellow-500" />
    </div>
  );
  if (rank === 2) return (
    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-400/15 border border-slate-400/30">
      <Medal className="h-4 w-4 text-slate-400" />
    </div>
  );
  if (rank === 3) return (
    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-700/15 border border-amber-700/30">
      <Medal className="h-4 w-4 text-amber-600" />
    </div>
  );
  return (
    <span className="font-mono text-sm text-muted-foreground w-8 text-center">
      {rank}
    </span>
  );
}

function StreakBadge({ streak }: { streak: number }) {
  if (streak === 0) return <span className="text-muted-foreground font-mono text-sm">—</span>;
  return (
    <div className={cn(
      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-xs font-bold",
      streak >= 5 ? "bg-orange-500/15 text-orange-400 border border-orange-500/30" :
      streak >= 3 ? "bg-amber-500/15 text-amber-400 border border-amber-500/30" :
                   "bg-muted text-muted-foreground border border-border"
    )}>
      <Flame className={cn("h-3 w-3", streak >= 3 ? "text-orange-400" : "text-muted-foreground")} />
      {streak}
    </div>
  );
}

function AccuracyBar({ pct }: { pct: number }) {
  // Lower error % = better. Map 0–20% error → 100–0 bar width
  const score = Math.max(0, Math.min(100, 100 - pct * 5));
  const color =
    score >= 80 ? "#05e7db" :
    score >= 60 ? "#facc15" :
    score >= 40 ? "#fb923c" : "#e05235";

  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${score}%`, backgroundColor: color }}
        />
      </div>
      <span className="font-mono text-xs text-muted-foreground tabular-nums">
        ±{pct.toFixed(1)}%
      </span>
    </div>
  );
}

export function LeaderboardTable({
  entries,
  highlightAddress,
  showPeriodToggle = true,
}: LeaderboardTableProps) {
  const [sortKey, setSortKey]   = useState<SortKey>("allTimePoints");
  const [sortDir, setSortDir]   = useState<SortDir>("desc");
  const [period, setPeriod]     = useState<"weekly" | "monthly" | "allTime">("allTime");

  const periodKey: SortKey =
    period === "weekly" ? "weeklyPoints" :
    period === "monthly" ? "monthlyPoints" : "allTimePoints";

  const sorted = [...entries].sort((a, b) => {
    const aVal = a[sortKey] as number;
    const bVal = b[sortKey] as number;
    return sortDir === "desc" ? bVal - aVal : aVal - bVal;
  });

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => d === "desc" ? "asc" : "desc");
    else { setSortKey(key); setSortDir("desc"); }
  };

  const SortIcon = ({ k }: { k: SortKey }) => {
    if (sortKey !== k) return <ChevronDown className="h-3 w-3 opacity-30" />;
    return sortDir === "desc"
      ? <ChevronDown className="h-3 w-3 text-cyan-400" />
      : <ChevronUp   className="h-3 w-3 text-cyan-400" />;
  };

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-cyan-500/10 border border-cyan-500/20">
          <Trophy className="h-5 w-5 text-cyan-400" />
        </div>
        <p className="text-sm font-medium">No rankings yet</p>
        <p className="text-xs text-muted-foreground max-w-xs">
          Once predictions are scored, analysts will appear here ranked by accuracy.
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* Period toggle */}
      {showPeriodToggle && (
        <div className="flex gap-1 mb-4 p-1 bg-muted rounded-lg w-fit">
          {(["weekly", "monthly", "allTime"] as const).map((p) => (
            <button
              key={p}
              onClick={() => { setPeriod(p); setSortKey(p === "weekly" ? "weeklyPoints" : p === "monthly" ? "monthlyPoints" : "allTimePoints"); }}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs font-mono font-medium transition-colors",
                period === p
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {p === "allTime" ? "All Time" : p === "weekly" ? "7 Days" : "30 Days"}
            </button>
          ))}
        </div>
      )}

      {/* Table */}
      <div className="rounded-lg border border-border overflow-hidden">
        {/* Header */}
        <div className="grid grid-cols-[40px_1fr_100px_80px_100px] gap-4 px-4 py-3 bg-muted/50 border-b border-border">
          <div />
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Analyst
          </span>
          <button
            onClick={() => toggleSort(periodKey)}
            className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
          >
            Points <SortIcon k={periodKey} />
          </button>
          <button
            onClick={() => toggleSort("streak")}
            className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors hidden sm:flex"
          >
            Streak <SortIcon k="streak" />
          </button>
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground hidden md:block">
            Accuracy
          </span>
        </div>

        {/* Rows */}
        <div className="divide-y divide-border">
          {sorted.map((entry, idx) => {
            const isHighlighted = entry.user.address === highlightAddress;
            const displayName = entry.user.ensName ?? entry.user.displayName;
            const initials = entry.user.displayName.slice(0, 2).toUpperCase();
            const pts =
              period === "weekly" ? entry.weeklyPoints :
              period === "monthly" ? entry.monthlyPoints :
              entry.allTimePoints;

            return (
              <Link
                key={entry.user.address}
                href={`/profile?address=${entry.user.address}`}
                className={cn(
                  "grid grid-cols-[40px_1fr_100px_80px_100px] gap-4 px-4 py-3.5 items-center",
                  "transition-colors hover:bg-muted/50 group",
                  isHighlighted && "bg-cyan-500/5 border-l-2 border-l-cyan-500"
                )}
              >
                {/* Rank */}
                <div className="flex justify-center">
                  <RankCell rank={idx + 1} />
                </div>

                {/* User */}
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar className="h-8 w-8 flex-shrink-0">
                    <AvatarFallback className="text-[10px]">{initials}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className={cn(
                      "text-sm font-medium truncate group-hover:text-cyan-400 transition-colors",
                      isHighlighted && "text-cyan-400"
                    )}>
                      {displayName}
                    </p>
                    <p className="font-mono text-[10px] text-muted-foreground truncate">
                      {truncateAddress(entry.user.address)}
                    </p>
                  </div>
                  {isHighlighted && (
                    <Badge variant="pending" className="text-[9px] font-mono hidden sm:flex">You</Badge>
                  )}
                </div>

                {/* Points */}
                <div>
                  <span className="font-mono text-sm font-bold tabular-nums">
                    {formatPoints(pts)}
                  </span>
                </div>

                {/* Streak */}
                <div className="hidden sm:block">
                  <StreakBadge streak={entry.streak} />
                </div>

                {/* Accuracy */}
                <div className="hidden md:block">
                  <AccuracyBar pct={entry.user.avgAccuracyPct} />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
