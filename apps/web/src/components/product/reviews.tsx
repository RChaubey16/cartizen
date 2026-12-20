'use client';

import type { ReviewListResponse, ReviewSort } from '@cartizen/contracts';
import { useInfiniteQuery } from '@tanstack/react-query';
import { CircleAlert } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api/client';
import { count, date } from '@/lib/format';
import { Stars } from './stars';

const PAGE_SIZE = 5;
const SORTS: { value: ReviewSort; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'highest', label: 'Highest rating' },
  { value: 'lowest', label: 'Lowest rating' },
];

/**
 * The average rating and how the reviews are spread over the stars.
 *
 * @param props - The summary.
 * @returns The average with one bar per star.
 */
function Summary({ summary }: { summary: ReviewListResponse['summary'] }) {
  return (
    <>
      <p className="flex items-baseline gap-3">
        <span className="num text-5xl leading-none font-extrabold tracking-[-0.04em] lg:text-[64px]">
          {summary.average?.toFixed(1)}
        </span>
        <span className="text-[15px] text-muted-foreground">
          out of 5 · {count(summary.count, 'review')}
        </span>
      </p>
      <dl className="flex flex-col gap-2 text-sm">
        {(['5', '4', '3', '2', '1'] as const).map((stars) => (
          <div key={stars} className="grid grid-cols-[48px_1fr_36px] items-center gap-3">
            <dt>{count(Number(stars), 'star')}</dt>
            <dd className="contents">
              <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-accent">
                <span
                  className="block h-full bg-primary"
                  style={{ width: `${(summary.distribution[stars] / summary.count) * 100}%` }}
                />
              </span>
              <span className="num text-right text-muted-foreground">
                {summary.distribution[stars]}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/**
 * The customer reviews of a product, a few at a time. Their text is written by customers
 * and only ever shown as plain text.
 *
 * @param props - The product's id.
 * @returns The reviews section.
 */
export function Reviews({ productId }: { productId: string }) {
  const [sort, setSort] = useState<ReviewSort>('newest');
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery(
    {
      queryKey: ['reviews', productId, sort],
      queryFn: ({ pageParam }) =>
        api<ReviewListResponse>(
          'GET',
          `/products/${productId}/reviews?sort=${sort}&page=${pageParam}&pageSize=${PAGE_SIZE}`,
        ),
      initialPageParam: 1,
      getNextPageParam: ({ page, total }) => (page * PAGE_SIZE < total ? page + 1 : undefined),
      placeholderData: (previous) => previous,
    },
  );
  const summary = data?.pages[0]?.summary;

  return (
    <section id="reviews" className="grid scroll-mt-4 gap-6 border-t pt-8 lg:grid-cols-12 lg:pt-12">
      <div className="flex flex-col gap-5 lg:col-span-4">
        <h2 className="text-h2 xl:text-[40px]">Reviews</h2>
        {summary && summary.count > 0 && <Summary summary={summary} />}
      </div>
      <div className="flex flex-col gap-2 lg:col-span-7 lg:col-start-6">
        {error && !data ? (
          <EmptyState
            icon={CircleAlert}
            title="Reviews didn’t load"
            action={
              <Button variant="outline" onClick={() => void refetch()}>
                Retry
              </Button>
            }
          >
            The product and price above are up to date.
          </EmptyState>
        ) : !summary ? (
          <div role="status" className="flex flex-col gap-4">
            <span className="sr-only">Loading reviews</span>
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : summary.count === 0 ? (
          <p className="text-muted-foreground">No reviews yet</p>
        ) : (
          <>
            <div className="flex items-center gap-3 lg:justify-end">
              <label htmlFor="review-sort" className="text-sm font-medium">
                Sort by
              </label>
              <Select
                id="review-sort"
                pill
                value={sort}
                options={SORTS}
                onChange={setSort}
                className="flex-1 lg:w-44 lg:flex-none"
              />
            </div>
            {data.pages.flatMap((page) =>
              page.items.map((review) => (
                <article key={review.id} className="flex flex-col gap-2 border-b py-6">
                  <div className="flex justify-between gap-4">
                    <Stars rating={review.rating} label={`${review.rating} out of 5`} />
                    <time dateTime={review.createdAt} className="num text-sm text-muted-foreground">
                      {date(review.createdAt)}
                    </time>
                  </div>
                  {review.title && (
                    <h3 className="text-lg font-bold tracking-[-0.01em] break-words">
                      {review.title}
                    </h3>
                  )}
                  <p className="leading-[1.55] break-words">{review.body}</p>
                  <span className="text-sm text-muted-foreground">{review.authorName}</span>
                </article>
              )),
            )}
            {hasNextPage && (
              <Button
                variant="outline"
                className="mt-6 w-full md:w-auto md:self-start"
                loading={isFetchingNextPage && 'Loading…'}
                onClick={() => void fetchNextPage()}
              >
                More reviews
              </Button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
