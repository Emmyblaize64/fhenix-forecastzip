"use client";

/**
 * LiveLeaderboard.tsx — Phase 5
 *
 * Client component that replaces all MOCK_LEADERBOARD / MOCK_ROUNDS usage
 * in the leaderboard page with live on-chain reads.
 *
 * - useLeaderboard(0, 100) → top 100 analysts from ScoreRegistry
 * - useLeaderboardSize()   → total analyst count (header stat)
 * - useRounds(0, 50)       → recently closed rounds grid
 *
 * Degrades gracefully to empty states when contracts are not deployed.
 */

import { Trophy, Users, Zap, Loader2 } from "lucide-react";
import { LeaderboardTable } from "@/components/leaderboard/LeaderboardTable";
import { PredictionCard } from "@/components/predictions/PredictionCard";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  useLeaderboard,
  useLeaderboardSize,
  useRounds,
} from "@/lib/contracts";
import { adaptContractLeaderboard, adaptContractRounds } from "@/lib/roundUtils";
import { formatCompactNumber } from "@/lib/utils";

// ─── Header ────────────────────────────────────────────────────

function LeaderboardHeader({
  totalAnalysts,
  topStreak,
  isLoading,
}: {
  totalAnalysts: number | null;
  topStreak: number;
  isLoading: boolean;
}) {
  return (
    <div className="border-b border-border bg-muted/20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-yellow-500/15 border border-yellow-500/30">
                <Trophy className="h-4 w-4 text-yellow-500" />
              </div>
              <Badge variant="pending" className="font-mono text-[10px] tracking-widest">
                Season 1 · Live
              </Badge>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-2">
              Analyst Rankings
            </h1>
            <p className="text-muted-foreground text-sm max-w-md">
              Ranked by prediction accuracy across all completed rounds. Seal better predictions to climb.
            </p>
          </div>

          {/* Quick stats */}
          <div className="flex gap-4">
            <div className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-4 py-3">
              <Users className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="font-mono text-lg font-bold tabular-nums">
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  ) : totalAnalysts !== null ? (
                    formatCompactNumber(totalAnalysts)
                  ) : (
                    "—"
                  )}
                </p>
                <p className="font-mono text-[10px] text-muted-foreground uppercase tracking-wider">
                  Analysts
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-4 py-3">
              <Zap className="h-4 w-4 text-orange-400" />
              <div>
                <p className="font-mono text-lg font-bold tabular-nums text-orange-400">
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  ) : topStreak > 0 ? (
                    topStreak
                  ) : (
                    "—"
                  )}
                </p>
                <p className="font-mono text-[10px] text-muted-foreground uppercase tracking-wider">
                  Top Streak
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────

export function LiveLeaderboard() {
  const { data: rawEntries, isLoading: lbLoading } = useLeaderboard(0n, 100n);
  const { data: lbSize, isLoading: sizeLoading } = useLeaderboardSize();
  const { data: rawRounds, isLoading: roundsLoading } = useRounds(0n, 50n);

  const entries = adaptContractLeaderboard(rawEntries as any);
  const allRounds = adaptContractRounds(rawRounds as any);
  const closedRounds = allRounds.filter(
    (r) => r.status === "closed" || r.status === "scoring"
  );

  const totalAnalysts = lbSize !== undefined ? Number(lbSize) : null;
  const topStreak = entries.length > 0
    ? Math.max(...entries.map((e) => e.streak))
    : 0;

  const isLoading = lbLoading || sizeLoading;

  return (
    <>
      <LeaderboardHeader
        totalAnalysts={totalAnalysts}
        topStreak={topStreak}
        isLoading={isLoading}
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 space-y-12">
        {/* Main leaderboard table */}
        <div>
          {lbLoading ? (
            <div className="flex justify-center py-20">
              <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
            </div>
          ) : entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 py-20 text-center">
              <Trophy className="h-10 w-10 text-muted-foreground opacity-30" />
              <p className="text-sm font-medium">No analysts ranked yet</p>
              <p className="text-xs text-muted-foreground max-w-xs">
                Rankings appear once the first prediction round is completed and scored on-chain.
              </p>
            </div>
          ) : (
            <LeaderboardTable entries={entries} showPeriodToggle={false} />
          )}
        </div>

        <Separator />

        {/* Recently completed rounds */}
        <div>
          <div className="mb-5">
            <h2 className="text-xl font-bold">Recently Completed</h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Rounds where predictions have been revealed and scored
            </p>
          </div>

          {roundsLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : closedRounds.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 py-12 text-center">
              <p className="text-sm text-muted-foreground">
                No completed rounds yet. Closed rounds will appear here after scoring.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {closedRounds.map((round) => (
                <PredictionCard key={round.id} round={round} />
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
