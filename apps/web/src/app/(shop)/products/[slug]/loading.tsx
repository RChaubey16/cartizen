import { Skeleton } from '@/components/ui/skeleton';

/**
 * Shown while a product loads.
 *
 * @returns The placeholder page.
 */
export default function ProductLoading() {
  return (
    <div
      role="status"
      className="page grid max-w-[1440px] items-start gap-6 lg:grid-cols-[1fr_400px] lg:gap-12 lg:pt-14"
    >
      <span className="sr-only">Loading product</span>
      <Skeleton className="aspect-[4/5] rounded-none" />
      <div className="flex flex-col gap-4">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-9 w-3/4" />
        <Skeleton className="h-6 w-1/4" />
        <Skeleton className="mt-6 h-32" />
        <Skeleton className="h-14 rounded-full" />
      </div>
    </div>
  );
}
