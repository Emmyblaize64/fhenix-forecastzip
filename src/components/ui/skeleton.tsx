import { cn } from "@/lib/utils";

/**
 * Skeleton — shimmering placeholder block for loading states.
 * Uses the brand cyan shimmer sweep defined in tailwind.config.ts
 * (animation: "shimmer") for an on-brand loading treatment instead
 * of a generic gray pulse.
 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-md bg-muted",
        "before:absolute before:inset-0",
        "before:bg-gradient-to-r before:from-transparent before:via-cyan-500/10 before:to-transparent",
        "before:animate-shimmer before:bg-[length:1000px_100%]",
        className
      )}
    />
  );
}
