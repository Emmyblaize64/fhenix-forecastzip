"use client";

/**
 * SubmitPredictionForm — Phase 2/3/4 implementation
 *
 * Real flow:
 *  1. Fetch open rounds from RoundManager (useRounds)
 *  2. User enters price target
 *  3. Client-side FHE encryption via @cofhe/sdk (Encryptable.uint64)
 *  4. Submit InEuint64 ciphertext to PredictionVault (useSubmitPrediction)
 *  5. Wait for tx receipt — show real tx hash
 */

import { useState, useEffect } from "react";
import {
  Lock, Shield, ChevronRight, AlertCircle, CheckCircle2, AlertTriangle, Loader2,
} from "lucide-react";
import { Encryptable } from "@cofhe/sdk";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useWallet } from "@/hooks/useWallet";
import { useCofheClient } from "@/hooks/useCofheClient";
import { useCountdown } from "@/hooks/useCountdown";
import { useRounds, useHasPredicted, useSubmitPrediction, isContractConfigured, CONTRACT_ADDRESSES } from "@/lib/contracts";
import { adaptContractRounds } from "@/lib/roundUtils";
import { formatCompactNumber, getAssetEmoji, truncateAddress, cn } from "@/lib/utils";
import type { Round } from "@/types";

type SubmitState = "idle" | "encrypting" | "confirming" | "done" | "error";

function StepIndicator({ step, current }: { step: number; current: number }) {
  const done = step < current;
  const active = step === current;
  return (
    <div className={cn(
      "flex h-6 w-6 items-center justify-center rounded-full text-xs font-mono font-bold border transition-colors",
      done   && "bg-cyan-500 border-cyan-500 text-white",
      active && "border-cyan-500 text-cyan-400 bg-cyan-500/10",
      !done && !active && "border-border text-muted-foreground"
    )}>
      {done ? "✓" : step}
    </div>
  );
}

function RoundPreview({ round }: { round: Round }) {
  const { formatted } = useCountdown(round.unlockTimestamp);
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-4 flex items-center gap-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-xl font-mono">
        {getAssetEmoji(round.assetSymbol)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="font-mono text-sm font-bold">{round.assetSymbol}</p>
          <Badge variant="unlocked" className="text-[10px] font-mono">Open</Badge>
        </div>
        <p className="text-xs text-muted-foreground">{round.assetName}</p>
      </div>
      <div className="text-right">
        <p className="font-mono text-xs text-muted-foreground">Unlocks in</p>
        <p className="font-mono text-sm font-bold tabular-nums text-[#05e7db]">{formatted}</p>
      </div>
    </div>
  );
}

export function SubmitPredictionForm({ defaultRoundId }: { defaultRoundId?: number }) {
  const { isConnected, connect, address } = useWallet();
  const { client: cofheClient, connected: cofheConnected } = useCofheClient();

  // ── Live rounds from RoundManager ─────────────────────────────
  const { data: rawRounds, isLoading: roundsLoading, isPending: roundsPending } = useRounds(0n, 50n);
  const allRounds = adaptContractRounds(rawRounds as any);
  const openRounds = allRounds.filter((r) => r.status === "open");

  const contractsDeployed = isContractConfigured(CONTRACT_ADDRESSES.RoundManager);

  const [selectedRoundId, setSelectedRoundId] = useState<number>(
    defaultRoundId ?? openRounds[0]?.id ?? 0
  );

  // Sync selectedRoundId when rounds load
  useEffect(() => {
    if (openRounds.length > 0 && selectedRoundId === 0) {
      setSelectedRoundId(openRounds[0].id);
    }
  }, [openRounds.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedRound = openRounds.find((r) => r.id === selectedRoundId) ?? openRounds[0];

  const [price, setPrice] = useState("");
  const [submitState, setSubmitState] = useState<SubmitState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // ── hasPredicted guard ────────────────────────────────────────
  const { data: hasPredicted } = useHasPredicted(
    selectedRound ? BigInt(selectedRound.id) : undefined,
    (address ?? undefined) as `0x${string}` | undefined
  );

  // ── Real contract write ───────────────────────────────────────
  const {
    submit,
    hash: txHash,
    isPending: isTxPending,
    isConfirming,
    isSuccess,
    error: txError,
  } = useSubmitPrediction();

  // Drive submit state from wagmi tx states
  useEffect(() => {
    if (isTxPending || isConfirming) setSubmitState("confirming");
  }, [isTxPending, isConfirming]);

  useEffect(() => {
    if (isSuccess) setSubmitState("done");
  }, [isSuccess]);

  useEffect(() => {
    if (txError) {
      setSubmitState("error");
      setErrorMessage(txError.message.slice(0, 120));
    }
  }, [txError]);

  // ── Handle submission ─────────────────────────────────────────
  const handleSubmit = async () => {
    if (!price || isNaN(parseFloat(price)) || parseFloat(price) <= 0) return;
    if (!selectedRound) return;
    if (!cofheClient) {
      setSubmitState("error");
      setErrorMessage("CoFHE client not initialised. Connect your wallet first.");
      return;
    }
    if (!cofheConnected) {
      setSubmitState("error");
      setErrorMessage("CoFHE client is not connected to the chain. Try reconnecting your wallet.");
      return;
    }

    setSubmitState("encrypting");
    setErrorMessage(null);

    try {
      // 6-decimal fixed-point: $3000.50 → 3_000_500_000n
      const priceInt = BigInt(Math.round(parseFloat(price) * 1_000_000));

      // Real FHE encryption via @cofhe/sdk
      // Produces { ctHash, securityZone, utype, signature } — the InEuint64 struct
      const encryptResult = await (cofheClient
        .encryptInputs([Encryptable.uint64(priceInt)] as any)
        .execute() as Promise<any>);

      const encryptedInput = encryptResult[0] as {
        ctHash: bigint;
        securityZone: number;
        utype: number;
        signature: `0x${string}`;
      };

      // Transition to confirming — wagmi will drive state from here
      setSubmitState("confirming");

      // Real on-chain submission to PredictionVault.submitPrediction()
      submit(BigInt(selectedRound.id), encryptedInput);
    } catch (err: unknown) {
      setSubmitState("error");
      setErrorMessage(
        err instanceof Error ? err.message.slice(0, 120) : "Encryption failed"
      );
    }
  };

  const reset = () => {
    setSubmitState("idle");
    setPrice("");
    setErrorMessage(null);
  };

  // ── Success state ─────────────────────────────────────────────
  if (submitState === "done") {
    const shortHash = txHash
      ? `${txHash.slice(0, 6)}…${txHash.slice(-4)}`
      : "—";

    return (
      <div className="flex flex-col items-center text-center py-10 gap-5 animate-fade-in">
        <div className="relative">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-cyan-500/15 border border-cyan-500/30">
            <Lock className="h-8 w-8 text-cyan-400" />
          </div>
          <div className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-[#05e7db] shadow-lg">
            <CheckCircle2 className="h-4 w-4 text-white" />
          </div>
        </div>

        <div>
          <h3 className="text-lg font-bold mb-1">Prediction Sealed</h3>
          <p className="text-sm text-muted-foreground max-w-xs">
            Your encrypted prediction is on-chain. No one can read it until the unlock date — not even the protocol.
          </p>
        </div>

        <div className="rounded-lg border border-border bg-muted/30 p-4 w-full text-left">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Submission receipt
          </p>
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <span className="text-xs text-muted-foreground">Asset</span>
              <span className="font-mono text-xs">{selectedRound?.assetSymbol}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-muted-foreground">Your prediction</span>
              <span className="font-mono text-xs text-cyan-400">••••••</span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-muted-foreground">Tx hash</span>
              {txHash ? (
                <a
                  href={`https://sepolia.etherscan.io/tx/${txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-xs text-cyan-400 hover:underline"
                >
                  {shortHash}
                </a>
              ) : (
                <span className="font-mono text-xs text-muted-foreground">—</span>
              )}
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-muted-foreground">Status</span>
              <Badge variant="unlocked" className="text-[10px] font-mono h-5">Confirmed</Badge>
            </div>
          </div>
        </div>

        <Button variant="outline" onClick={reset} className="font-mono text-sm">
          Submit Another
        </Button>
      </div>
    );
  }

  // ── Error state ───────────────────────────────────────────────
  if (submitState === "error") {
    return (
      <div className="flex flex-col items-center text-center py-10 gap-5 animate-fade-in">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-destructive/10 border border-destructive/30">
          <AlertTriangle className="h-8 w-8 text-destructive" />
        </div>
        <div>
          <h3 className="text-lg font-bold mb-1">Submission Failed</h3>
          <p className="text-sm text-muted-foreground max-w-xs">
            {errorMessage ?? "Your prediction could not be sealed on-chain. No funds or data were lost."}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={reset} className="font-mono text-sm">
            Cancel
          </Button>
          <Button variant="brand" onClick={handleSubmit} className="font-mono text-sm">
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  // ── Encrypting / Confirming states ────────────────────────────
  if (submitState === "encrypting" || submitState === "confirming") {
    const stepNumber = submitState === "encrypting" ? 1 : 2;
    return (
      <div className="flex flex-col items-center text-center py-10 gap-5 animate-fade-in">
        <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-cyan-500/10 border border-cyan-500/20">
          <Lock className="h-8 w-8 text-cyan-400 animate-pulse" />
          <div className="absolute inset-0 rounded-full border border-cyan-500/20 animate-ping" />
        </div>
        <div>
          <h3 className="text-base font-bold mb-1">
            {submitState === "encrypting" ? "Encrypting with FHE…" : "Confirming on Fhenix…"}
          </h3>
          <p className="text-sm text-muted-foreground">
            {submitState === "encrypting"
              ? "Your price is being encrypted client-side. The ciphertext will be stored on-chain."
              : "Broadcasting your sealed prediction to the Fhenix network."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <StepIndicator step={1} current={stepNumber} />
            <span className="text-xs text-muted-foreground">Encrypt</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
          <div className="flex items-center gap-2">
            <StepIndicator step={2} current={stepNumber} />
            <span className="text-xs text-muted-foreground">Submit</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
          <div className="flex items-center gap-2">
            <StepIndicator step={3} current={stepNumber} />
            <span className="text-xs text-muted-foreground">Confirm</span>
          </div>
        </div>
      </div>
    );
  }

  // ── Main form ─────────────────────────────────────────────────

  // Contracts not deployed yet
  if (!contractsDeployed) {
    return (
      <div className="flex flex-col items-center text-center py-10 gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted border border-border">
          <Lock className="h-7 w-7 text-muted-foreground" />
        </div>
        <div>
          <h3 className="text-base font-bold mb-1">Contracts Not Deployed</h3>
          <p className="text-sm text-muted-foreground max-w-xs">
            The PredictionVault contract address is not configured. Deploy the contracts and set{" "}
            <code className="text-xs font-mono">NEXT_PUBLIC_PREDICTION_VAULT_ADDRESS</code> to enable submissions.
          </p>
        </div>
      </div>
    );
  }

  // Rounds loading — check isPending too: on the very first render React Query
  // has isPending=true but isLoading=false (fetch hasn't fired yet), which would
  // otherwise fall through to "No Open Rounds" before the effect starts.
  if (roundsLoading || roundsPending) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground font-mono">Loading rounds…</p>
      </div>
    );
  }

  // No open rounds
  if (openRounds.length === 0) {
    return (
      <div className="flex flex-col items-center text-center py-10 gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted border border-border">
          <Lock className="h-7 w-7 text-muted-foreground" />
        </div>
        <div>
          <h3 className="text-base font-bold mb-1">No Open Rounds</h3>
          <p className="text-sm text-muted-foreground max-w-xs">
            There are no active prediction rounds on-chain right now. Check back when the operator creates a new round.
          </p>
        </div>
      </div>
    );
  }

  const alreadySubmitted = Boolean(hasPredicted);

  return (
    <div className="space-y-6">
      {/* FHE notice */}
      <div className="flex gap-3 rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-3.5">
        <Shield className="h-4 w-4 text-cyan-400 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-xs font-semibold text-cyan-400 mb-0.5">FHE-encrypted submission</p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Your price target is encrypted in your browser before it's sent to the blockchain.
            No one — not the protocol, not validators — can read it until the unlock date.
          </p>
        </div>
      </div>

      {/* CoFHE status (only when wallet connected but CoFHE not ready) */}
      {isConnected && !cofheConnected && (
        <div className="flex items-center gap-2 rounded-md border border-amber-500/20 bg-amber-500/5 p-3">
          <Loader2 className="h-4 w-4 text-amber-500 flex-shrink-0 animate-spin" />
          <p className="text-xs text-amber-500">
            Connecting to CoFHE network and fetching FHE keys…
          </p>
        </div>
      )}

      {/* Already submitted warning */}
      {alreadySubmitted && (
        <div className="flex items-center gap-2 rounded-md border border-amber-500/20 bg-amber-500/5 p-3">
          <AlertCircle className="h-4 w-4 text-amber-500 flex-shrink-0" />
          <p className="text-xs text-amber-500">
            You already sealed a prediction for this round. Each wallet may submit once per round.
          </p>
        </div>
      )}

      {/* Step 1 — Select round */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <StepIndicator step={1} current={1} />
          <Label className="text-sm font-medium">Select round</Label>
        </div>
        <Select
          value={String(selectedRoundId)}
          onValueChange={(v) => setSelectedRoundId(Number(v))}
        >
          <SelectTrigger className="font-mono text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {openRounds.map((r) => (
              <SelectItem key={r.id} value={String(r.id)} className="font-mono text-sm">
                {r.assetSymbol} — {r.assetName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {selectedRound && <RoundPreview round={selectedRound} />}
      </div>

      {/* Step 2 — Price target */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <StepIndicator step={2} current={1} />
          <Label htmlFor="price" className="text-sm font-medium">
            Your price target (USD)
          </Label>
        </div>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-muted-foreground text-sm">
            $
          </span>
          <Input
            id="price"
            type="number"
            placeholder="0.00"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="pl-7 font-mono text-sm"
            min="0"
            step="0.01"
          />
        </div>
        {price && !isNaN(parseFloat(price)) && (
          <p className="text-xs text-muted-foreground font-mono">
            Will be encrypted as: <span className="text-cyan-400">euint64 ciphertext</span>
          </p>
        )}
      </div>

      {/* Stats preview */}
      {selectedRound && (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md bg-muted/50 px-3 py-2.5">
            <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Participants
            </p>
            <p className="font-mono text-sm font-bold mt-0.5">
              {formatCompactNumber(selectedRound.participantCount)}
            </p>
          </div>
          <div className="rounded-md bg-muted/50 px-3 py-2.5">
            <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Round ID
            </p>
            <p className="font-mono text-sm font-bold mt-0.5">
              #{selectedRound.id}
            </p>
          </div>
        </div>
      )}

      {/* CTA */}
      {isConnected ? (
        <Button
          variant="brand"
          size="lg"
          className="w-full font-mono text-sm gap-2"
          onClick={handleSubmit}
          disabled={
            !price ||
            isNaN(parseFloat(price)) ||
            parseFloat(price) <= 0 ||
            alreadySubmitted ||
            !cofheConnected ||
            submitState !== "idle"
          }
        >
          <Lock className="h-4 w-4" />
          {alreadySubmitted ? "Already Submitted" : "Encrypt & Seal Prediction"}
        </Button>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-md border border-amber-500/20 bg-amber-500/5 p-3">
            <AlertCircle className="h-4 w-4 text-amber-500 flex-shrink-0" />
            <p className="text-xs text-amber-500">Connect your wallet to submit a prediction.</p>
          </div>
          <Button variant="brand" size="lg" className="w-full font-mono text-sm gap-2" onClick={connect}>
            Connect Wallet to Submit
          </Button>
        </div>
      )}
    </div>
  );
}
