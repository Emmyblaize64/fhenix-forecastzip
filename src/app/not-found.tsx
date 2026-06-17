import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/Logo";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-5 px-4 text-center">
      <Logo size={40} asLink={false} />

      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-cyan-500/10 border border-cyan-500/20">
        <Search className="h-7 w-7 text-cyan-400" />
      </div>

      <div>
        <p className="font-mono text-5xl font-bold text-cyan-400/30 mb-2">404</p>
        <h1 className="text-xl font-bold mb-1.5">Round not found</h1>
        <p className="text-sm text-muted-foreground max-w-sm">
          This page doesn't exist — or the round you're looking for hasn't been sealed yet.
        </p>
      </div>

      <Link href="/">
        <Button variant="brand" className="font-mono text-sm">
          Back to Home
        </Button>
      </Link>
    </div>
  );
}
