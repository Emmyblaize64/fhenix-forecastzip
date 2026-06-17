import type { Metadata } from "next";
import { Trophy, Users, Zap } from "lucide-react";
import { LeaderboardTable } from "@/components/leaderboard/LeaderboardTable";
import { PredictionCard } from "@/components/predictions/PredictionCard";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { MOCK_LEADERBOARD, MOCK_ROUNDS } from "@/data/mock";
import { formatCompactNumber } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "See the top Fhenix Forecast analysts ranked by prediction accuracy.",
};

function LeaderboardHeader() {
  const totalParticipants = MOCK_LEADERBOARD.length;
  const topStreak = Math.max(...MOCK_LEADERBOARD.map((e) => e.streak));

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
                  {formatCompactNumber(2340)}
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
                  {topStreak}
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

export default function LeaderboardPage() {
  const closedRounds = MOCK_ROUNDS.filter(
    (r) => r.status === "closed" || r.status === "scoring"
  );

  return (
    <>
      <LeaderboardHeader />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 space-y-12">
        {/* Main leaderboard */}
        <div>
          <LeaderboardTable
            entries={MOCK_LEADERBOARD}
            showPeriodToggle={true}
          />
        </div>

        <Separator />

        {/* Recent closed rounds */}
        <div>
          <div className="mb-5">
            <h2 className="text-xl font-bold">Recently Completed</h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Rounds where predictions have been revealed and scored
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {closedRounds.map((round) => (
              <PredictionCard key={round.id} round={round} />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
