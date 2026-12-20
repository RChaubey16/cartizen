'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/**
 * Keeps a list's filters in the address, so a filtered list can be shared and reloaded.
 *
 * @returns Builds the address for a change, and goes to it. Changing a filter returns to page 1.
 */
export function useQueryState(): {
  href: (change: Record<string, string | undefined>) => string;
  set: (change: Record<string, string | undefined>) => void;
} {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const href = (change: Record<string, string | undefined>): string => {
    const next = new URLSearchParams(params);
    next.delete('page');
    for (const [name, value] of Object.entries(change)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    const query = next.toString();
    return query ? `${pathname}?${query}` : pathname;
  };
  return { href, set: (change) => router.replace(href(change), { scroll: false }) };
}
