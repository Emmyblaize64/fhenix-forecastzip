import Link from "next/link";
import { Github, Twitter, ExternalLink } from "lucide-react";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="border-t border-border/60 bg-background">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-3">
          {/* Brand */}
          <div>
            <div className="mb-3">
              <Logo size={24} withWordmark asLink={false} />
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-[220px]">
              Encrypted price predictions on Fhenix. Seal your alpha. Reveal when the market speaks.
            </p>
          </div>

          {/* Navigation */}
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-3">
              Navigation
            </p>
            <ul className="space-y-2">
              {[
                { href: "/",            label: "Home" },
                { href: "/leaderboard", label: "Leaderboard" },
                { href: "/submit",      label: "Submit Prediction" },
                { href: "/profile",     label: "My Profile" },
              ].map(({ href, label }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="text-sm text-muted-foreground hover:text-cyan-400 transition-colors"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Resources */}
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-3">
              Resources
            </p>
            <ul className="space-y-2">
              {[
                { href: "https://fhenix.io",                   label: "Fhenix Protocol",      external: true },
                { href: "https://cofhe-docs.fhenix.zone",       label: "CoFHE Documentation",  external: true },
                { href: "https://sepolia.etherscan.io",         label: "Block Explorer",       external: true },
                { href: "https://github.com",                  label: "GitHub",               external: true },
              ].map(({ href, label, external }) => (
                <li key={href}>
                  <a
                    href={href}
                    target={external ? "_blank" : undefined}
                    rel={external ? "noopener noreferrer" : undefined}
                    className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-cyan-400 transition-colors"
                  >
                    {label}
                    {external && <ExternalLink className="h-3 w-3 opacity-60" />}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-border/60 pt-6">
          <p className="font-mono text-[11px] text-muted-foreground">
            © 2026 Fhenix Forecast · Built on{" "}
            <a
              href="https://fhenix.io"
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-400 hover:text-cyan-300 transition-colors"
            >
              Fhenix CoFHE
            </a>
          </p>
          <div className="flex items-center gap-3">
            <a
              href="https://twitter.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground hover:text-cyan-400 transition-colors"
              aria-label="Twitter"
            >
              <Twitter className="h-4 w-4" />
            </a>
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground hover:text-cyan-400 transition-colors"
              aria-label="GitHub"
            >
              <Github className="h-4 w-4" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
