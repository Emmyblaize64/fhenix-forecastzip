import { Skeleton } from "@/components/ui/skeleton";

export default function LeaderboardLoading() {
  return (
    <>
      {/* Header skeleton */}
      <div className="border-b border-border bg-muted/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
          <Skeleton className="h-6 w-32 mb-3" />
          <Skeleton className="h-10 w-64 mb-2" />
          <Skeleton className="h-4 w-96" />
        </div>
      </div>

      {/* Table skeleton */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        <Skeleton className="h-9 w-48 mb-4" />
        <div className="rounded-lg border border-border overflow-hidden">
          <div className="grid grid-cols-[40px_1fr_100px_80px_100px] gap-4 px-4 py-3 bg-muted/50 border-b border-border">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-3 w-12" />
            ))}
          </div>
          <div className="divide-y divide-border">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3.5">
                <Skeleton className="h-8 w-8 rounded-full flex-shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-2.5 w-20" />
                </div>
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
