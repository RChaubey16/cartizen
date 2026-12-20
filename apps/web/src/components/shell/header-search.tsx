'use client';

import { Search } from 'lucide-react';
import Form from 'next/form';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * The search field in the desktop header. It keeps the words on the results page.
 *
 * @returns The form, hidden below 1024 px.
 */
export function HeaderSearch() {
  const params = useSearchParams();
  const q = usePathname() === '/search' ? (params.get('q') ?? '') : '';
  return (
    <Form action="/search" role="search" className="relative hidden lg:block">
      <Search className="absolute top-1/2 left-3 size-[18px] -translate-y-1/2" aria-hidden />
      <input
        // A new search replaces what was typed.
        key={q}
        type="search"
        name="q"
        required
        maxLength={100}
        defaultValue={q}
        aria-label="Search products"
        placeholder="Search"
        className="h-10 w-36 rounded-full bg-secondary pr-4 pl-10 placeholder:text-muted-foreground xl:w-[200px]"
      />
    </Form>
  );
}
