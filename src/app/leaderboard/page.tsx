/**
 * leaderboard/page.tsx — Phase 5
 *
 * Server component (kept for metadata export). Dynamic content is
 * extracted into LiveLeaderboard ("use client") so wagmi hooks work.
 */

import type { Metadata } from "next";
import { LiveLeaderboard } from "@/components/leaderboard/LiveLeaderboard";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "See the top Fhenix Forecast analysts ranked by prediction accuracy.",
};

export default function LeaderboardPage() {
  return <LiveLeaderboard />;
}
