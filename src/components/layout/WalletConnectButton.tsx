"use client";

import { useState, useEffect } from "react";
import { Wallet, LogOut, Copy, ExternalLink, ChevronDown, AlertTriangle, Loader2 } from "lucide-react";
import { useSwitchChain } from "wagmi";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useWallet } from "@/hooks/useWallet";
import { sepolia, arbitrumSepolia, isCofheSupportedChain, getExplorerAddressUrl } from "@/lib/wagmi";
import { truncateAddress, cn } from "@/lib/utils";

// ─── Chain indicator pill ──────────────────────────────────
function ChainBadge({ chainId }: { chainId: number | undefined }) {
  if (!chainId) return null;

  const isSupported = isCofheSupportedChain(chainId);

  if (!isSupported) {
    return (
      <Badge
        variant="destructive"
        className="h-5 gap-1 font-mono text-[9px] px-1.5"
      >
        <AlertTriangle className="h-2.5 w-2.5" />
        Wrong Network
      </Badge>
    );
  }

  const label = chainId === arbitrumSepolia.id ? "Arbitrum Sepolia" : "Sepolia";

  return (
    <Badge
      variant="pending"
      className="h-5 font-mono text-[9px] px-1.5"
    >
      ⬡ {label}
    </Badge>
  );
}

// ─── Wrong-network banner ──────────────────────────────────
function WrongNetworkBanner() {
  const { switchChain, isPending } = useSwitchChain();

  return (
    <div className="border-b border-border bg-destructive/5 px-3 py-2.5">
      <div className="flex items-center gap-2 mb-2">
        <AlertTriangle className="h-3.5 w-3.5 text-destructive flex-shrink-0" />
        <p className="text-xs font-semibold text-destructive">Wrong network</p>
      </div>
      <p className="text-[11px] text-muted-foreground mb-2 leading-relaxed">
        Switch to Sepolia to submit predictions on CoFHE.
      </p>
      <Button
        size="sm"
        variant="destructive"
        className="w-full h-7 text-xs font-mono gap-1.5"
        disabled={isPending}
        onClick={() => switchChain({ chainId: sepolia.id })}
      >
        {isPending ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          "Switch to Sepolia"
        )}
      </Button>
    </div>
  );
}

// ─── Main component ────────────────────────────────────────
export function WalletConnectButton() {
  const {
    isConnected,
    isReconnecting,
    address,
    displayAddress,
    connect,
    disconnect,
    chainId,
  } = useWallet();

  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  // ── SSR / pre-mount placeholder ──────────────────────────
  // The server has no knowledge of localStorage wallet state, so it always
  // renders as disconnected. The client may immediately be reconnecting or
  // already connected (different elements). Returning a stable placeholder
  // until after mount eliminates all hydration mismatches regardless of the
  // wallet's connection state.
  if (!mounted) {
    return (
      <Button
        variant="brand"
        size="sm"
        disabled
        className="gap-2 font-mono text-xs tracking-wide opacity-0 pointer-events-none"
        aria-hidden="true"
      >
        <Wallet className="h-3.5 w-3.5" />
        Connect Wallet
      </Button>
    );
  }

  const isSupported = isCofheSupportedChain(chainId);

  const handleCopy = () => {
    if (address) {
      navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  // ── Reconnecting skeleton ────────────────────────────────
  if (isReconnecting) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-border bg-muted/50 px-3 py-1.5 opacity-60">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
        <span className="font-mono text-xs text-muted-foreground hidden sm:inline">
          Reconnecting…
        </span>
      </div>
    );
  }

  // ── Not connected ────────────────────────────────────────
  if (!isConnected) {
    return (
      <Button
        variant="brand"
        size="sm"
        onClick={connect}
        className="gap-2 font-mono text-xs tracking-wide"
      >
        <Wallet className="h-3.5 w-3.5" />
        Connect Wallet
      </Button>
    );
  }

  // ── Connected ────────────────────────────────────────────
  return (
    <div className="relative">
      {/* Trigger button */}
      <button
        onClick={() => setMenuOpen((v) => !v)}
        className={cn(
          "flex items-center gap-2 rounded-md border px-3 py-1.5",
          "font-mono text-sm transition-colors",
          isSupported
            ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-300 hover:border-cyan-500/50 hover:bg-cyan-500/15"
            : "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15"
        )}
      >
        <Avatar className="h-5 w-5">
          <AvatarFallback className="text-[9px]">
            {address ? address.slice(2, 4).toUpperCase() : "??"}
          </AvatarFallback>
        </Avatar>

        {/* Show chain badge on wrong network, address on correct network */}
        {!isSupported ? (
          <span className="hidden sm:flex items-center gap-1.5">
            <AlertTriangle className="h-3 w-3" />
            <span className="text-xs">Wrong Network</span>
          </span>
        ) : (
          <span className="hidden sm:inline">{displayAddress}</span>
        )}

        <ChevronDown
          className={cn(
            "h-3 w-3 transition-transform duration-200",
            menuOpen && "rotate-180"
          )}
        />
      </button>

      {/* Dropdown */}
      {menuOpen && (
        <>
          {/* Click-away backdrop */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setMenuOpen(false)}
          />

          <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-lg border border-border bg-card shadow-xl shadow-black/20 overflow-hidden">

            {/* Wrong-network banner (shown only when needed) */}
            {!isSupported && <WrongNetworkBanner />}

            {/* Account info */}
            <div className="px-3 py-3 border-b border-border">
              <div className="flex items-center gap-2.5 mb-2">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="text-xs">
                    {address ? address.slice(2, 4).toUpperCase() : "??"}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">
                    {displayAddress}
                  </p>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    {address ? truncateAddress(address, 8) : ""}
                  </p>
                </div>
              </div>
              <ChainBadge chainId={chainId} />
            </div>

            {/* Actions */}
            <div className="p-1">
              <button
                onClick={handleCopy}
                className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? "Copied!" : "Copy address"}
              </button>

              <a
                href={address ? getExplorerAddressUrl(address, chainId) : "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                onClick={() => setMenuOpen(false)}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                View on Explorer
              </a>

              <div className="my-1 h-px bg-border" />

              <button
                onClick={() => {
                  disconnect();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
