import type { Metadata } from "next";
import { Lock, Info } from "lucide-react";
import { SubmitPredictionForm } from "@/components/predictions/SubmitPredictionForm";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { SCORING_TIERS } from "@/data/mock";

export const metadata: Metadata = {
  title: "Submit Prediction",
  description: "Seal your encrypted token price prediction on Fhenix.",
};

function ScoringReference() {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <Info className="h-4 w-4 text-muted-foreground" />
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Scoring Tiers
          </p>
        </div>
        <div className="space-y-2.5">
          {SCORING_TIERS.map((tier) => (
            <div key={tier.label} className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className="h-2 w-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: tier.color }}
                />
                <span className="text-sm font-medium">{tier.label}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-muted-foreground">
                  {tier.maxErrorPct >= 999
                    ? ">20% error"
                    : `≤${tier.maxErrorPct}% error`
                  }
                </span>
                <span
                  className="font-mono text-xs font-bold min-w-[40px] text-right"
                  style={{ color: tier.color }}
                >
                  {tier.points > 0 ? `+${tier.points}` : "0"} pts
                </span>
              </div>
            </div>
          ))}
        </div>

        <Separator className="my-4" />

        <div className="space-y-2">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Streak Multipliers
          </p>
          {[
            { label: "3 accurate in a row", bonus: "1.25×" },
            { label: "5 accurate in a row", bonus: "1.5×" },
          ].map(({ label, bonus }) => (
            <div key={label} className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{label}</span>
              <span className="font-mono text-xs font-bold text-orange-400">{bonus}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function HowItWorks() {
  const steps = [
    {
      icon: "01",
      title: "Choose a round",
      desc: "Pick an open prediction round for the asset you want to call.",
    },
    {
      icon: "02",
      title: "Enter your price target",
      desc: "Type the price you think the asset will reach by the unlock date.",
    },
    {
      icon: "03",
      title: "FHE encrypts it",
      desc: "Your browser encrypts the value into an FHE ciphertext before it leaves your device.",
    },
    {
      icon: "04",
      title: "Sealed on-chain",
      desc: "The ciphertext is stored in the Fhenix smart contract. Unreadable to anyone until unlock.",
    },
    {
      icon: "05",
      title: "Reveal & score",
      desc: "At unlock, the oracle posts the real price. Contract decrypts all predictions and scores them.",
    },
  ];

  return (
    <Card>
      <CardContent className="p-5">
        <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-4">
          How It Works
        </p>
        <div className="space-y-3.5">
          {steps.map(({ icon, title, desc }) => (
            <div key={icon} className="flex gap-3">
              <span className="font-mono text-[10px] text-cyan-400 font-bold mt-0.5 w-5 flex-shrink-0">
                {icon}
              </span>
              <div>
                <p className="text-sm font-medium">{title}</p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function SubmitPage({
  searchParams,
}: {
  searchParams: Promise<{ round?: string }>;
}) {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      {/* Page header */}
      <div className="mb-8">
        <div className="flex items-center gap-2.5 mb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-500/30">
            <Lock className="h-4 w-4 text-cyan-400" />
          </div>
          <span className="font-mono text-[10px] uppercase tracking-widest text-cyan-400">
            FHE-Encrypted
          </span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-2">
          Seal a Prediction
        </h1>
        <p className="text-muted-foreground text-sm max-w-md">
          Your price target is encrypted before it leaves your browser. The chain only sees a ciphertext.
        </p>
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8">
        {/* Left — Form */}
        <Card>
          <CardContent className="p-6">
            <SubmitPredictionForm />
          </CardContent>
        </Card>

        {/* Right — Reference */}
        <div className="space-y-4">
          <ScoringReference />
          <HowItWorks />
        </div>
      </div>
    </div>
  );
}
