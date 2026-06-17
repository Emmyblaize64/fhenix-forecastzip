"use client";

import { useSearchParams } from "next/navigation";
import { ExternalLink, Copy, Check } from "lucide-react";
import { useState, Suspense } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { UserStats } from "@/components/profile/UserStats";
import { useWallet } from "@/hooks/useWallet";
import { getExplorerAddressUrl } from "@/lib/wagmi";
import {
  MOCK_USERS, MOCK_ME, MOCK_MY_HISTORY,
} from "@/data/mock";
import {
  truncateAddress, formatDate, formatPoints, getScoringTier, cn,
} from "@/lib/utils";
import type { PredictionHistory } from "@/types";

function HistoryRow({ item }: { item: PredictionHistory }) {
  const tier = getScoringTier(item.errorPct);
  const pctChange = ((item.predictedPrice - item.actualPrice) / item.actualPrice) * 100;

  return (
    <div className="grid grid-cols-[1fr_90px_80px_70px_70px] gap-4 px-4 py-3.5 items-center border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
      {/* Asset + date */}
      <div>
        <p className="font-mono text-sm font-medium">{item.asset}</p>
        <p className="font-mono text-[10px] text-muted-foreground">{formatDate(item.date)}</p>
      </div>

      {/* Predicted */}
      <div className="text-right">
        <p className="font-mono text-sm font-medium">${item.predictedPrice.toFixed(2)}</p>
        <p className="font-mono text-[10px] text-muted-foreground">
          {pctChange >= 0 ? "+" : ""}{pctChange.toFixed(1)}% off
        </p>
      </div>

      {/* Actual */}
      <div className="text-right">
        <p className="font-mono text-sm text-muted-foreground">${item.actualPrice.toFixed(2)}</p>
      </div>

      {/* Error */}
      <div className="text-right">
        <span
          className="font-mono text-xs font-bold"
          style={{ color: tier.color }}
        >
          ±{item.errorPct.toFixed(1)}%
        </span>
      </div>

      {/* Points */}
      <div className="text-right">
        <span
          className="font-mono text-sm font-bold"
          style={{ color: item.pointsEarned > 0 ? tier.color : "#6b7280" }}
        >
          {item.pointsEarned > 0 ? `+${item.pointsEarned}` : "—"}
        </span>
      </div>
    </div>
  );
}

function PredictionHistoryTable({ history }: { history: PredictionHistory[] }) {
  return (
    <Card>
      <CardContent className="p-0">
        {/* Header */}
        <div className="grid grid-cols-[1fr_90px_80px_70px_70px] gap-4 px-4 py-3 border-b border-border">
          {["Round", "Predicted", "Actual", "Error", "Points"].map((h) => (
            <span
              key={h}
              className={cn(
                "font-mono text-[10px] uppercase tracking-widest text-muted-foreground",
                h !== "Round" && "text-right"
              )}
            >
              {h}
            </span>
          ))}
        </div>
        {history.map((item, idx) => (
          <HistoryRow key={idx} item={item} />
        ))}
      </CardContent>
    </Card>
  );
}

function ProfileHeader({
  address,
  isSelf,
}: {
  address: string;
  isSelf: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const user = MOCK_USERS.find((u) => u.address === address) ?? MOCK_ME;

  const handleCopy = () => {
    navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="border-b border-border bg-muted/20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
          {/* Avatar */}
          <Avatar className="h-16 w-16 border-2 border-cyan-500/30">
            <AvatarFallback className="text-xl font-mono font-bold">
              {user.displayName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-2xl font-bold">{user.displayName}</h1>
              {isSelf && (
                <Badge variant="pending" className="font-mono text-[10px]">You</Badge>
              )}
              <Badge variant="outline" className="font-mono text-[10px]">
                #{user.globalRank} Global
              </Badge>
            </div>
            {user.ensName && (
              <p className="text-sm text-cyan-400 font-mono mb-1">{user.ensName}</p>
            )}
            <div className="flex items-center gap-2">
              <p className="font-mono text-xs text-muted-foreground">
                {truncateAddress(address, 8)}
              </p>
              <button
                onClick={handleCopy}
                className="text-muted-foreground hover:text-foreground transition-colors"
                aria-label="Copy address"
              >
                {copied
                  ? <Check className="h-3.5 w-3.5 text-[#05e7db]" />
                  : <Copy className="h-3.5 w-3.5" />
                }
              </button>
              <a
                href={getExplorerAddressUrl(address)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted-foreground hover:text-foreground transition-colors"
                aria-label="View on explorer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <div className="flex gap-3 flex-shrink-0">
            <div className="text-center">
              <p className="font-mono text-2xl font-bold tabular-nums">
                {formatPoints(user.totalPoints)}
              </p>
              <p className="font-mono text-[10px] text-muted-foreground uppercase tracking-wider">
                Total Points
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProfileContent() {
  const searchParams = useSearchParams();
  const { address: connectedAddress } = useWallet();

  const queryAddress = searchParams.get("address");
  const address = queryAddress ?? connectedAddress ?? MOCK_ME.address;
  const isSelf = address === connectedAddress || (!queryAddress && !connectedAddress);

  const user = MOCK_USERS.find((u) => u.address === address) ?? MOCK_ME;
  const history = address === MOCK_ME.address ? MOCK_MY_HISTORY : MOCK_MY_HISTORY.slice(0, 3);

  return (
    <>
      <ProfileHeader address={address} isSelf={isSelf} />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-8">
          {/* Left — Stats sidebar */}
          <div>
            <UserStats user={user} history={history} />
          </div>

          {/* Right — Full history */}
          <div>
            <div className="mb-4">
              <h2 className="text-xl font-bold">Prediction History</h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                All completed predictions, most recent first
              </p>
            </div>

            {history.length > 0 ? (
              <PredictionHistoryTable history={history} />
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-16 gap-3">
                  <p className="text-muted-foreground text-sm">No predictions yet.</p>
                  <Button variant="brand" size="sm" className="font-mono text-xs">
                    Submit First Prediction
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center py-32">
        <div className="font-mono text-sm text-muted-foreground animate-pulse">
          Loading profile…
        </div>
      </div>
    }>
      <ProfileContent />
    </Suspense>
  );
}
