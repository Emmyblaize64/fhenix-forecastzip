"use client";

/**
 * profile/page.tsx — Phase 6
 *
 * Replaces all MOCK_USERS / MOCK_ME / MOCK_MY_HISTORY usage with live
 * on-chain reads via:
 *   useUserProfile(address)  → ScoreRegistry.getProfile()
 *   useUserRank(address)     → ScoreRegistry.getRank()
 *
 * Prediction history is NOT available from the contract as a direct view
 * function — it requires event-log scraping (PredictionRevealed events).
 * History is therefore shown as an empty state pending a future indexer
 * integration. The rest of the profile (stats, rank, streak, etc.) is live.
 */

import { useSearchParams } from "next/navigation";
import { ExternalLink, Copy, Check, Loader2 } from "lucide-react";
import { useState, Suspense } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { UserStats } from "@/components/profile/UserStats";
import { useWallet } from "@/hooks/useWallet";
import { getExplorerAddressUrl } from "@/lib/wagmi";
import { useUserProfile, useUserRank, isContractConfigured, CONTRACT_ADDRESSES } from "@/lib/contracts";
import { adaptContractProfile } from "@/lib/roundUtils";
import { truncateAddress, formatPoints, cn } from "@/lib/utils";
import type { User } from "@/types";

// ─── Sub-components preserved from original ────────────────────

function ProfileHeader({
  address,
  user,
  rank,
  isSelf,
}: {
  address: string;
  user: User | null;
  rank: number;
  isSelf: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const initials = address ? address.slice(2, 4).toUpperCase() : "??";
  const displayName = user?.displayName ?? truncateAddress(address, 6);
  const displayRank = rank > 0 ? rank : user?.globalRank ?? 0;

  return (
    <div className="border-b border-border bg-muted/20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <Avatar className="h-16 w-16 border-2 border-cyan-500/30">
            <AvatarFallback className="text-xl font-mono font-bold">
              {initials}
            </AvatarFallback>
          </Avatar>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-2xl font-bold font-mono">{displayName}</h1>
              {isSelf && (
                <Badge variant="pending" className="font-mono text-[10px]">You</Badge>
              )}
              {displayRank > 0 && (
                <Badge variant="outline" className="font-mono text-[10px]">
                  #{displayRank} Global
                </Badge>
              )}
            </div>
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
                {user ? formatPoints(user.totalPoints) : "—"}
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

// ─── Profile content ───────────────────────────────────────────

function ProfileContent() {
  const searchParams = useSearchParams();
  const { address: connectedAddress } = useWallet();

  const queryAddress = searchParams.get("address");
  const address = (queryAddress ?? connectedAddress ?? "") as `0x${string}`;
  const isSelf = !queryAddress || address.toLowerCase() === connectedAddress?.toLowerCase();

  const contractsReady = isContractConfigured(CONTRACT_ADDRESSES.ScoreRegistry);

  const { data: rawProfile, isLoading: profileLoading } = useUserProfile(
    address || undefined
  );
  const { data: rawRank, isLoading: rankLoading } = useUserRank(
    address || undefined
  );

  const isLoading = profileLoading || rankLoading;

  // Build user object from on-chain data
  const rank = rawRank !== undefined ? Number(rawRank) : 0;
  const user: User | null = rawProfile
    ? adaptContractProfile(rawProfile as any, rank)
    : null;

  // No wallet connected and no address param
  if (!address) {
    return (
      <div className="flex flex-col items-center justify-center py-32 gap-4">
        <p className="text-muted-foreground text-sm font-mono">
          Connect your wallet or provide an ?address= parameter to view a profile.
        </p>
      </div>
    );
  }

  // Contracts not deployed
  if (!contractsReady) {
    const fallbackUser: User = {
      address,
      displayName: truncateAddress(address, 6),
      totalPoints: 0,
      globalRank: 0,
      currentStreak: 0,
      bestStreak: 0,
      roundsEntered: 0,
      roundsWon: 0,
      avgAccuracyPct: 0,
      joinedAt: new Date(0).toISOString(),
    };
    return (
      <>
        <ProfileHeader address={address} user={fallbackUser} rank={0} isSelf={isSelf} />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card/40 py-16 text-center">
            <p className="text-sm font-medium">ScoreRegistry Not Deployed</p>
            <p className="text-xs text-muted-foreground max-w-xs">
              Set <code className="font-mono text-xs">NEXT_PUBLIC_SCORE_REGISTRY_ADDRESS</code> to load live profile data.
            </p>
          </div>
        </div>
      </>
    );
  }

  // Loading
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-32 gap-4">
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground font-mono">Loading profile…</p>
      </div>
    );
  }

  // Profile data loaded (may be zero-value if new user)
  const displayUser: User = user ?? {
    address,
    displayName: truncateAddress(address, 6),
    totalPoints: 0,
    globalRank: rank,
    currentStreak: 0,
    bestStreak: 0,
    roundsEntered: 0,
    roundsWon: 0,
    avgAccuracyPct: 0,
    joinedAt: new Date(0).toISOString(),
  };

  // Prediction history requires event-log indexing — not available via contract view functions
  const history: never[] = [];

  return (
    <>
      <ProfileHeader address={address} user={displayUser} rank={rank} isSelf={isSelf} />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-8">
          {/* Left — Stats sidebar */}
          <div>
            <UserStats user={displayUser} history={history} />
          </div>

          {/* Right — Prediction history */}
          <div>
            <div className="mb-4">
              <h2 className="text-xl font-bold">Prediction History</h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                All completed predictions, most recent first
              </p>
            </div>

            <Card>
              <CardContent className="flex flex-col items-center justify-center py-16 gap-3">
                <p className="text-muted-foreground text-sm">
                  {displayUser.roundsEntered === 0
                    ? "No predictions yet."
                    : `${displayUser.roundsEntered} round${displayUser.roundsEntered !== 1 ? "s" : ""} entered — history available after an indexer is integrated.`}
                </p>
                {displayUser.roundsEntered === 0 && (
                  <Button variant="brand" size="sm" className="font-mono text-xs" asChild>
                    <a href="/submit">Submit First Prediction</a>
                  </Button>
                )}
              </CardContent>
            </Card>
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
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    }>
      <ProfileContent />
    </Suspense>
  );
}
