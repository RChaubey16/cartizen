'use client';

import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { ApiError } from '@/lib/api/error';
import { Button } from './button';
import { EmptyState } from './empty-state';
import { Skeleton } from './skeleton';

type LoadStateProps = {
  /** What is being loaded, e.g. "Your orders". */
  what: string;
  /** The failure, if loading failed. */
  error: Error | null;
  onRetry: () => unknown;
  /** Where to go when it doesn't exist. */
  back?: ReactNode;
  /** The height of each grey block. */
  rows?: string;
};

/**
 * Fills the place of content that is loading, is missing, or failed to load.
 *
 * @param props - What is loading and what went wrong.
 * @returns Grey blocks, or an explanation with one next step.
 */
export function LoadState({ what, error, onRetry, back, rows = 'h-24' }: LoadStateProps) {
  if (!error) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <span className="sr-only">Loading</span>
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className={rows} />
        ))}
      </div>
    );
  }
  // A malformed id is refused as invalid; to the visitor that is the same as "not found".
  const missing = error instanceof ApiError && [400, 404].includes(error.status);
  if (missing && back) {
    return (
      <EmptyState icon={CircleAlert} title="We can’t find that" action={back}>
        It may belong to another account, or the link is wrong.
      </EmptyState>
    );
  }
  return (
    <EmptyState
      icon={CircleAlert}
      title={`${what} didn’t load`}
      action={
        <Button variant="outline" onClick={() => void onRetry()}>
          Retry
        </Button>
      }
    >
      Something went wrong on our side or with your connection.
    </EmptyState>
  );
}
