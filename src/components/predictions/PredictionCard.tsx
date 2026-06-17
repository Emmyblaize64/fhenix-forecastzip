"use client";

import Link from "next/link";
import { Users, Trophy, Lock, Unlock, Clock, TrendingUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCountdown } from "@/hooks/useCountdown";
import { formatPrice, formatCompactNumber, getAssetEmoji, cn } from "@/lib/utils";
import type { Round } from "@/types";

interface PredictionCardProps {
  round: Round;
  userHasPredicted?: boolean;
}

function StatusBadge({ status }: { status: Round["status"] }) {
  const variants: Record<Round["status"], React.ComponentProps<typeof Badge>["variant"]> = {
    open:    "unlocked",
    locked:  "locked",
    scoring: "pending",
    closed:  "closed",
  };
  const labels = {
    open:    "Open",
    locked:  "Locked",
    scoring: "Scoring",
    closed:  "Closed",
  };
  const icons = {
    open:    <span className="h-1.5 w-1.5 rounded-full bg-[#05e7db] animate-pulse-slow" />,
    locked:  <Lock className="h-3 w-3" />,
    scoring: <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse-slow" />,
    closed:  <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />,
  };

  return (
    <Badge variant={variants[status]} className="gap-1.5 font-mono text-[10px] tracking-wide">
      {icons[status]}
      {labels[status]}
    </Badge>
  );
}

function CountdownDisplay({ unlockTimestamp, status }: { unlockTimestamp: string; status: Round["status"] }) {
  const { formatted, isExpired } = useCountdown(unlockTimestamp);

  if (status === "closed") {
    return (
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <Unlock className="h-3.5 w-3.5" />
        <span className="font-mono text-xs">Revealed</span>
      </div>
    );
  }

  if (isExpired || status === "scoring") {
    return (
      <div className="flex items-center gap-1.5 text-cyan-400">
        <TrendingUp className="h-3.5 w-3.5" />
        <span className="font-mono text-xs">Computing scores</span>
      </div>
    );
  }

  return (
    <div className={cn(
      "flex items-center gap-1.5",
      status === "locked" ? "text-[#e05235]" : "text-muted-foreground"
    )}>
      <Clock className="h-3.5 w-3.5" />
      <span className="font-mono text-xs tabular-nums">{formatted}</span>
    </div>
  );
}

export function PredictionCard({ round, userHasPredicted }: PredictionCardProps) {
  const isSubmittable = round.status === "open";

  return (
    <Card className={cn(
      "group relative overflow-hidden transition-all duration-200",
      "hover:border-cyan-500/30 hover:shadow-lg hover:shadow-cyan-500/5",
      isSubmittable && "hover:-translate-y-0.5"
    )}>
      {/* Top accent stripe */}
      <div className={cn(
        "absolute inset-x-0 top-0 h-0.5",
        round.status === "open"    && "bg-[#05e7db]",
        round.status === "locked"  && "bg-[#e05235]",
        round.status === "scoring" && "bg-cyan-500",
        round.status === "closed"  && "bg-border",
      )} />

      <CardContent className="p-5">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg text-lg",
              "bg-muted font-mono"
            )}>
              {getAssetEmoji(round.assetSymbol)}
            </div>
            <div>
              <p className="font-mono text-sm font-bold leading-none">{round.assetSymbol}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{round.assetName}</p>
            </div>
          </div>
          <StatusBadge status={round.status} />
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="rounded-md bg-muted/50 px-3 py-2">
            <div className="flex items-center gap-1.5 mb-0.5">
              <Users className="h-3 w-3 text-muted-foreground" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Entries
              </span>
            </div>
            <p className="font-mono text-sm font-bold tabular-nums">
              {formatCompactNumber(round.participantCount)}
            </p>
          </div>
          <div className="rounded-md bg-muted/50 px-3 py-2">
            <div className="flex items-center gap-1.5 mb-0.5">
              <Trophy className="h-3 w-3 text-muted-foreground" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Pool
              </span>
            </div>
            <p className="font-mono text-sm font-bold tabular-nums">
              ${formatCompactNumber(round.prizePool)}
            </p>
          </div>
        </div>

        {/* Actual price if revealed */}
        {round.actualPrice && (
          <div className="mb-4 rounded-md border border-[rgba(5,231,219,0.2)] bg-[rgba(5,231,219,0.05)] px-3 py-2">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#05e7db] mb-0.5">
              Final Price
            </p>
            <p className="font-mono text-sm font-bold text-[#05e7db]">
              {formatPrice(round.actualPrice)}
            </p>
          </div>
        )}

        {/* Footer row */}
        <div className="flex items-center justify-between">
          <CountdownDisplay
            unlockTimestamp={round.unlockTimestamp}
            status={round.status}
          />

          {isSubmittable ? (
            userHasPredicted ? (
              <span className="font-mono text-[10px] text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 rounded px-2 py-1">
                ✓ Submitted
              </span>
            ) : (
              <Link href={`/submit?round=${round.id}`}>
                <Button size="sm" variant="violet" className="h-7 text-xs font-mono">
                  <Lock className="h-3 w-3" />
                  Seal Prediction
                </Button>
              </Link>
            )
          ) : (
            <Link href={`/leaderboard?round=${round.id}`}>
              <Button size="sm" variant="outline" className="h-7 text-xs font-mono">
                View Results
              </Button>
            </Link>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
