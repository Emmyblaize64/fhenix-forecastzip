import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface LogoProps {
  /** Pixel size of the square mark. Default 28. */
  size?: number;
  /** Show "Fhenix Forecast" wordmark next to the mark. */
  withWordmark?: boolean;
  /** Wrap in a link to home. Default true. */
  asLink?: boolean;
  /**
   * Pass true only for the single Logo instance most likely to be the
   * page's Largest Contentful Paint element — typically the Navbar
   * mark or a hero-section mark. Never set this on Footer, error,
   * or 404 page instances (always below the fold / rarely visited).
   */
  priority?: boolean;
  className?: string;
}

/**
 * Fhenix Forecast logo — single source of truth.
 *
 * Usage guidelines:
 *   - Mark only (no wordmark): compact UI surfaces — favicons, avatars,
 *     loading spinners, mobile nav collapsed state.
 *   - Mark + wordmark: navbar (desktop), footer, landing page hero,
 *     auth/empty states, anywhere brand identity needs full presence.
 *   - Minimum clear space: keep at least 25% of the mark's size as
 *     empty padding on all sides. Never crop the brackets.
 *   - Minimum size: do not render the mark below 20px — the bracket
 *     strokes and asterisk become illegible.
 *   - Never recolor the mark. Never place on a background with
 *     insufficient contrast (the navy square already provides its
 *     own backdrop — do not nest it inside another colored shape).
 */
export function Logo({
  size = 28,
  withWordmark = false,
  asLink = true,
  priority = false,
  className,
}: LogoProps) {
  const content = (
    <div className={cn("flex items-center gap-2.5", className)}>
      <Image
        src="/logo-mark.png"
        alt="Fhenix Forecast"
        width={size}
        height={size}
        className="rounded-[22%] flex-shrink-0"
        priority={priority}
      />
      {withWordmark && (
        <span className="font-mono font-bold tracking-tight whitespace-nowrap">
          <span className="text-cyan-400">Fhenix</span>
          <span className="text-foreground"> Forecast</span>
        </span>
      )}
    </div>
  );

  if (!asLink) return content;

  return (
    <Link href="/" aria-label="Fhenix Forecast home">
      {content}
    </Link>
  );
}
