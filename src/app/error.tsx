"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/Logo";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // In production, send this to an error reporting service.
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-5 px-4 text-center">
      <Logo size={40} asLink={false} />

      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10 border border-destructive/30">
        <AlertTriangle className="h-7 w-7 text-destructive" />
      </div>

      <div>
        <h1 className="text-xl font-bold mb-1.5">Something went wrong</h1>
        <p className="text-sm text-muted-foreground max-w-sm">
          An unexpected error occurred while loading this page. Your wallet and on-chain
          predictions are unaffected.
        </p>
      </div>

      <div className="flex gap-2">
        <Button variant="outline" onClick={() => (window.location.href = "/")} className="font-mono text-sm">
          Go Home
        </Button>
        <Button variant="brand" onClick={reset} className="font-mono text-sm">
          Try Again
        </Button>
      </div>

      {error.digest && (
        <p className="font-mono text-[10px] text-muted-foreground">
          Error ref: {error.digest}
        </p>
      )}
    </div>
  );
}
