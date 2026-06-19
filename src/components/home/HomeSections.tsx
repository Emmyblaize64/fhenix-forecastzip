"use client";

/**
 * HomeSections.tsx — Phase 1/5
 *
 * Replaces all MOCK_* data with live on-chain reads:
 *   PlatformStats  → useLeaderboardSize() + useRoundCount()
 *   ActiveRounds   → useRounds() + adaptContractRounds()
 *   TopAnalysts    → useLeaderboard() + adaptContractLeaderboard()
 *
 * Degrades gracefully to empty states when contracts are not deployed.
 */

import { Lock, TrendingUp, Trophy, ArrowRight, Zap, Loader2 } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Logo } from "@/components/layout/Logo";
import { PredictionCard } from "@/components/predictions/PredictionCard";
import {
  useRoundCount,
  useRounds,
  useLeaderboard,
  useLeaderboardSize,
} from "@/lib/contracts";
import { adaptContractRounds, adaptContractLeaderboard } from "@/lib/roundUtils";
import { formatCompactNumber, formatPoints } from "@/lib/utils";

// ─── Hero ──────────────────────────────────────────────────────

export function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-background bg-navy-radial border-b border-border">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-cyan-500/8 rounded-full blur-3xl" />
        <div className="absolute top-20 right-10 w-[200px] h-[200px] bg-cyan-400/6 rounded-full blur-2xl" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-20 md:py-28">
        <div className="flex flex-col items-center text-center gap-6 max-w-3xl mx-auto">
          <Logo size={56} asLink={false} className="mb-2" />

          <Badge variant="pending" className="font-mono text-[11px] tracking-widest gap-2 px-3 py-1">
            <Zap className="h-3 w-3" />
            Powered by Fhenix CoFHE
          </Badge>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight leading-tight">
            Seal your alpha.{" "}
            <span className="gradient-text glow-cyan-text">
              Let the market
            </span>{" "}
            reveal the truth.
          </h1>

          <p className="text-lg text-muted-foreground max-w-xl leading-relaxed">
            Submit encrypted token price predictions. They stay sealed on-chain until the unlock date —
            then the best analysts rise to the top.
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-3 mt-2">
            <Link href="/submit">
              <Button variant="brand" size="xl" className="gap-2 font-mono">
                <Lock className="h-4 w-4" />
                Seal a Prediction
              </Button>
            </Link>
            <Link href="/leaderboard">
              <Button variant="outline" size="xl" className="gap-2 font-mono">
                View Rankings
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2 mt-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-[#e05235]" />
              <span>Encrypt prediction</span>
            </div>
            <ArrowRight className="h-3.5 w-3.5 opacity-40 rotate-90 sm:rotate-0" />
            <div className="flex items-center gap-2">
              <TrendingUp className="h-3.5 w-3.5 text-cyan-400" />
              <span>Wait for unlock</span>
            </div>
            <ArrowRight className="h-3.5 w-3.5 opacity-40 rotate-90 sm:rotate-0" />
            <div className="flex items-center gap-2">
              <Trophy className="h-3.5 w-3.5 text-yellow-500" />
              <span>Earn ranking points</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Platform Stats ────────────────────────────────────────────

function StatPill({ value, label }: { value: string | null; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1 px-6 py-4 rounded-xl border border-border bg-card">
      <span className="font-mono text-2xl font-bold tabular-nums text-foreground">
        {value ?? <span className="text-muted-foreground text-lg opacity-40">—</span>}
      </span>
      <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
    </div>
  );
}

export function PlatformStats() {
  const { data: leaderboardSize } = useLeaderboardSize();
  const { data: roundCount } = useRoundCount();

  return (
    <section className="bg-muted/30 border-b border-border">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatPill
            value={roundCount !== undefined ? String(Number(roundCount)) : null}
            label="Rounds Run"
          />
          <StatPill
            value={
              leaderboardSize !== undefined
                ? formatCompactNumber(Number(leaderboardSize))
                : null
            }
            label="Analysts"
          />
          <StatPill
            value={roundCount !== undefined ? String(Number(roundCount)) : null}
            label="Total Rounds"
          />
          <StatPill
            value={
              leaderboardSize !== undefined
                ? formatCompactNumber(Number(leaderboardSize))
                : null
            }
            label="Leaderboard"
          />
        </div>
      </div>
    </section>
  );
}

// ─── Active Rounds ─────────────────────────────────────────────

function EmptyRoundsState() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 py-16 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-cyan-500/10 border border-cyan-500/20">
        <Lock className="h-5 w-5 text-cyan-400" />
      </div>
      <p className="text-sm font-medium">No active rounds right now</p>
      <p className="text-xs text-muted-foreground max-w-xs">
        New prediction rounds open regularly. Check back soon or explore past results.
      </p>
      <Link href="/leaderboard">
        <Button variant="outline" size="sm" className="font-mono text-xs mt-1">
          View Past Rounds
        </Button>
      </Link>
    </div>
  );
}

export function ActiveRounds() {
  const { data: rawRounds, isLoading } = useRounds(0n, 20n);
  const allRounds = adaptContractRounds(rawRounds as any);
  const openRounds = allRounds.filter((r) => r.status === "open" || r.status === "locked");

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 py-12">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold">Active Rounds</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            {isLoading
              ? "Loading rounds…"
              : `${openRounds.length} round${openRounds.length !== 1 ? "s" : ""} accepting predictions`}
          </p>
        </div>
        <Link href="/submit">
          <Button variant="outline" size="sm" className="font-mono text-xs gap-1.5">
            View all <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : openRounds.length === 0 ? (
        <EmptyRoundsState />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {openRounds.map((round) => (
            <PredictionCard key={round.id} round={round} />
          ))}
        </div>
      )}
    </section>
  );
}

// ─── Top Analysts ──────────────────────────────────────────────

export function TopAnalysts() {
  const { data: rawEntries, isLoading } = useLeaderboard(0n, 5n);
  const top5 = adaptContractLeaderboard(rawEntries as any);

  return (
    <section className="border-t border-border bg-muted/20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold">Top Analysts</h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              All-time leaderboard leaders
            </p>
          </div>
          <Link href="/leaderboard">
            <Button variant="outline" size="sm" className="font-mono text-xs gap-1.5">
              Full Rankings <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : top5.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 py-12 text-center">
            <Trophy className="h-8 w-8 text-muted-foreground opacity-40" />
            <p className="text-sm text-muted-foreground">
              No analysts ranked yet. Be the first to seal a prediction.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {top5.map((entry, idx) => (
              <Link
                key={entry.user.address}
                href={`/profile?address=${entry.user.address}`}
                className="flex items-center gap-4 rounded-lg border border-border bg-card p-4 hover:border-cyan-500/30 hover:bg-cyan-500/5 transition-all"
              >
                <span className="font-mono text-sm text-muted-foreground w-5 text-center">
                  {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `${idx + 1}`}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate font-mono">
                    {entry.user.displayName}
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {entry.user.roundsEntered} round{entry.user.roundsEntered !== 1 ? "s" : ""} entered
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-bold tabular-nums">
                    {formatPoints(entry.allTimePoints)}
                  </p>
                  <p className="font-mono text-[10px] text-muted-foreground">points</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
