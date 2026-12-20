import { cn } from '@/lib/cn';

/**
 * A grey block that stands in for content while it loads.
 *
 * @param props - Classes for its size.
 * @returns The block.
 */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-skeleton rounded-sm bg-muted', className)} />;
}

/**
 * Stands in for a grid of product tiles.
 *
 * @param props - How many tiles.
 * @returns The grid; screen readers hear "Loading".
 */
export function TileGridSkeleton({ tiles = 8 }: { tiles?: number }) {
  return (
    <div role="status" className="grid grid-cols-2 gap-x-2 gap-y-8 md:grid-cols-4 md:gap-x-3">
      <span className="sr-only">Loading products</span>
      {Array.from({ length: tiles }, (_, index) => (
        <div key={index} className="flex flex-col gap-3">
          <Skeleton className="aspect-square rounded-none" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      ))}
    </div>
  );
}
