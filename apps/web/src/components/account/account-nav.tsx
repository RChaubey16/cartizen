'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useUser } from '@/lib/api/queries';
import { SignOut } from './sign-out';

const LINKS = [
  { href: '/account/profile', label: 'Profile' },
  { href: '/account/addresses', label: 'Addresses' },
  { href: '/account/orders', label: 'Orders' },
  { href: '/account/access-tokens', label: 'Access tokens' },
  { href: '/account/agent-checkouts', label: 'Agent checkouts' },
];
const PILL =
  'flex min-h-11 shrink-0 items-center rounded-full bg-secondary px-4 whitespace-nowrap text-[15px] font-medium hover:bg-accent lg:w-full lg:bg-transparent lg:hover:bg-secondary';

/**
 * The account menu: a column from 1024 px, a row that scrolls sideways below it.
 *
 * @returns The menu.
 */
export function AccountNav() {
  const pathname = usePathname();
  const { data: user } = useUser();
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    // Brings the current pill into view without moving the page itself.
    const row = list.current;
    const current = row?.querySelector<HTMLElement>('[aria-current]');
    if (row && current) row.scrollLeft = current.offsetLeft - row.offsetLeft - 20;
  }, [pathname]);

  return (
    <nav aria-label="Account" className="lg:w-60 lg:shrink-0">
      <p className="hidden truncate px-4 pb-3 text-sm text-muted-foreground lg:block">
        {user?.name ?? '\u00a0'}
      </p>
      <ul
        ref={list}
        className="relative -mx-5 flex gap-2 overflow-x-auto border-b px-5 py-2 [scrollbar-width:none] md:-mx-8 md:px-8 lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:border-0 lg:p-0"
      >
        {LINKS.map(({ href, label }) => (
          <li key={href} className="shrink-0">
            <Link
              href={href}
              aria-current={pathname.startsWith(href) ? 'page' : undefined}
              className={`${PILL} aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground lg:aria-[current=page]:bg-secondary lg:aria-[current=page]:text-foreground`}
            >
              {label}
            </Link>
          </li>
        ))}
        {user?.role === 'ADMIN' && (
          <li>
            <Link href="/admin" className={PILL}>
              Admin
            </Link>
          </li>
        )}
        <li className="shrink-0 lg:mt-3 lg:border-t lg:pt-3">
          <SignOut className={`${PILL} text-muted-foreground`} />
        </li>
      </ul>
    </nav>
  );
}
