"use client";

import { Flame, Target, Trophy, TrendingUp, Hash, Calendar } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formatPoints, formatDate, getRankOrdinal, getScoringTier, cn } from "@/lib/utils";
import type { User, PredictionHistory } from "@/types";

interface UserStatsProps {
  user: User;
  history?: PredictionHistory[];
}

function StatCard({
  icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  accent?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-2 mb-2">
          <div className={cn("flex h-7 w-7 items-center justify-center rounded-md bg-muted", accent)}>
            {icon}
          </div>
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            {label}
          </span>
        </div>
        <p className="font-mono text-xl font-bold tabular-nums">{value}</p>
        {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
      </CardContent>
    </Card>
  );
}

function AccuracyMeter({ avgPct }: { avgPct: number }) {
  // 0% error = 100 score, 20%+ error = 0 score
  const score = Math.max(0, Math.min(100, Math.round(100 - avgPct * 5)));
  const tier = getScoringTier(avgPct);

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-muted">
              <Target className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              Avg Accuracy
            </span>
          </div>
          <span
            className="font-mono text-xs font-bold px-2 py-0.5 rounded"
            style={{ color: tier.color, backgroundColor: `${tier.color}18` }}
          >
            {tier.label}
          </span>
        </div>
        <div className="flex items-end justify-between mb-2">
          <p className="font-mono text-xl font-bold tabular-nums">±{avgPct.toFixed(1)}%</p>
          <p className="font-mono text-sm text-muted-foreground">{score}/100</p>
        </div>
        <Progress
          value={score}
          className="h-2"
          style={{ "--tw-bg-opacity": "1" } as React.CSSProperties}
        />
        <div
          className="mt-1 h-2 rounded-full overflow-hidden bg-muted"
          style={{ display: "none" }}
        />
      </CardContent>
    </Card>
  );
}

function StreakDisplay({ current, best }: { current: number; best: number }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-orange-500/10">
            <Flame className="h-3.5 w-3.5 text-orange-400" />
          </div>
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Streak
          </span>
        </div>
        <div className="flex items-end gap-4">
          <div>
            <p className="font-mono text-xl font-bold tabular-nums text-orange-400">{current}</p>
            <p className="text-xs text-muted-foreground">Current</p>
          </div>
          <div className="pb-0.5 text-muted-foreground">
            <span className="text-lg font-mono">/</span>
          </div>
          <div>
            <p className="font-mono text-xl font-bold tabular-nums">{best}</p>
            <p className="text-xs text-muted-foreground">Best ever</p>
          </div>
        </div>
        {/* Streak dots */}
        <div className="flex gap-1 mt-3">
          {Array.from({ length: Math.max(best, 5) }).map((_, i) => (
            <div
              key={i}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                i < current ? "bg-orange-400" : "bg-muted"
              )}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function RecentHistory({ history }: { history: PredictionHistory[] }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-3">
          Recent Predictions
        </p>
        <div className="space-y-2.5">
          {history.slice(0, 5).map((h, idx) => {
            const tier = getScoringTier(h.errorPct);
            return (
              <div
                key={idx}
                className="flex items-center justify-between gap-3 py-1"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="h-1.5 w-1.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: tier.color }}
                  />
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-medium">{h.asset}</p>
                    <p className="text-[10px] text-muted-foreground">{formatDate(h.date)}</p>
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <p
                    className="font-mono text-xs font-bold"
                    style={{ color: tier.color }}
                  >
                    +{h.pointsEarned}
                  </p>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    ±{h.errorPct.toFixed(1)}%
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

export function UserStats({ user, history = [] }: UserStatsProps) {
  const winRate = user.roundsEntered > 0
    ? Math.round((user.roundsWon / user.roundsEntered) * 100)
    : 0;

  return (
    <div className="space-y-4">
      {/* Top stats grid */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard
          icon={<Hash className="h-3.5 w-3.5 text-cyan-400" />}
          label="Global Rank"
          value={getRankOrdinal(user.globalRank)}
          sub={`Top ${Math.ceil((user.globalRank / 2340) * 100)}% of all analysts`}
          accent="bg-cyan-500/10"
        />
        <StatCard
          icon={<Trophy className="h-3.5 w-3.5 text-yellow-500" />}
          label="Total Points"
          value={formatPoints(user.totalPoints)}
          sub={`${user.roundsWon} round wins`}
          accent="bg-yellow-500/10"
        />
        <StatCard
          icon={<TrendingUp className="h-3.5 w-3.5 text-[#05e7db]" />}
          label="Rounds"
          value={`${user.roundsEntered}`}
          sub={`${winRate}% win rate`}
          accent="bg-[rgba(5,231,219,0.1)]"
        />
        <StatCard
          icon={<Calendar className="h-3.5 w-3.5 text-muted-foreground" />}
          label="Member Since"
          value={formatDate(user.joinedAt).split(",")[0]}
          sub={formatDate(user.joinedAt).split(",")[1]?.trim()}
          accent="bg-muted"
        />
      </div>

      {/* Accuracy meter */}
      <AccuracyMeter avgPct={user.avgAccuracyPct} />

      {/* Streak */}
      <StreakDisplay current={user.currentStreak} best={user.bestStreak} />

      {/* History */}
      {history.length > 0 ? (
        <RecentHistory history={history} />
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-2 py-10 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-cyan-500/10 border border-cyan-500/20">
              <TrendingUp className="h-4 w-4 text-cyan-400" />
            </div>
            <p className="text-sm font-medium">No predictions yet</p>
            <p className="text-xs text-muted-foreground max-w-[220px]">
              Once this analyst submits a sealed prediction, their accuracy history appears here.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
