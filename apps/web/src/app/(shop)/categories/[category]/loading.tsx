import { Skeleton, TileGridSkeleton } from '@/components/ui/skeleton';

/**
 * Shown while a listing loads for the first time.
 *
 * @returns The placeholder page.
 */
export default function ListingLoading() {
  return (
    <div className="page flex flex-col gap-8 pt-8">
      <Skeleton className="h-12 w-64 xl:h-16" />
      <Skeleton className="h-11 w-full" />
      <TileGridSkeleton />
    </div>
  );
}
