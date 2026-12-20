'use client';

import { User } from 'lucide-react';
import Link from 'next/link';
import { useUser } from '@/lib/api/queries';

/**
 * Says whose account this is, so nobody confirms for someone else.
 *
 * @returns The name with a link to the account.
 */
export function SignedInAs() {
  const { data: user } = useUser();
  return (
    <div className="flex min-w-0 items-center gap-3 text-sm text-muted-foreground">
      {user && <span className="hidden truncate md:block">Signed in as {user.name}</span>}
      <Link
        href="/account/agent-checkouts"
        aria-label="Account"
        className="flex size-11 items-center justify-center rounded-full text-foreground hover:bg-secondary"
      >
        <User className="size-5" aria-hidden />
      </Link>
    </div>
  );
}
