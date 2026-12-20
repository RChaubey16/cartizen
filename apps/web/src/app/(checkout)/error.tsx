'use client';

import { Button } from '@/components/ui/button';

/**
 * Shown when a page can't be loaded.
 *
 * @param props - A function that renders the page again.
 * @returns The error page.
 */
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="page flex flex-col items-start gap-4 py-24">
      <h1 className="text-h1">This page didn’t load</h1>
      <p className="max-w-md text-muted-foreground">
        Something went wrong on our side or with your connection.
      </p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
