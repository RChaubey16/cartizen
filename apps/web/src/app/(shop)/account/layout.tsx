import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AccountNav } from '@/components/account/account-nav';

export const metadata: Metadata = { robots: { index: false } };

/**
 * The frame around the account pages. `proxy.ts` sends visitors who aren't signed in away.
 *
 * @param props - The page.
 * @returns The menu beside, or on phones above, the page.
 */
export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="page flex flex-col gap-6 lg:flex-row lg:gap-16 lg:pt-10">
      <AccountNav />
      <div className="flex min-w-0 flex-1 flex-col gap-6 lg:gap-10">{children}</div>
    </div>
  );
}
