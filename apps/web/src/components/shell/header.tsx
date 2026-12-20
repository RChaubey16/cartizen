import type { CategoryNode } from '@cartizen/contracts';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { getCategories } from '@/lib/api/server';
import { AgentNotice } from './agent-notice';
import { CategoryMenu } from './category-menu';
import { HeaderActions } from './header-actions';
import { MobileMenu } from './mobile-menu';
import { MobileSearch } from './mobile-search';

/**
 * Loads the categories for the navigation. The page still works without them.
 *
 * @returns The category tree, or an empty list when the API can't be reached.
 */
export async function loadNavCategories(): Promise<CategoryNode[]> {
  return getCategories().catch(() => []);
}

/**
 * The header of every shop page: wordmark, categories, search, account and cart.
 *
 * @returns The header, with a notice above it while an agent's checkout waits.
 */
export async function Header() {
  const categories = await loadNavCategories();
  return (
    <header className="relative z-40 bg-background">
      <AgentNotice />
      <div className="mx-auto flex h-14 max-w-[1920px] items-center justify-between gap-4 px-2 md:px-5 lg:h-16 lg:px-12 xl:gap-8">
        <div className="flex items-center gap-0.5">
          <MobileMenu categories={categories} />
          <Link href="/" className="text-[22px] font-extrabold tracking-[-0.045em] lg:text-2xl">
            Cartizen
          </Link>
        </div>
        <CategoryMenu categories={categories} />
        <div className="flex items-center lg:gap-2">
          <form action="/search" role="search" className="relative hidden lg:block">
            <Search className="absolute top-1/2 left-3 size-[18px] -translate-y-1/2" aria-hidden />
            <input
              type="search"
              name="q"
              required
              maxLength={100}
              aria-label="Search products"
              placeholder="Search"
              className="h-10 w-36 rounded-full bg-secondary pr-4 pl-10 placeholder:text-muted-foreground xl:w-[200px]"
            />
          </form>
          <MobileSearch categories={categories} />
          <HeaderActions />
        </div>
      </div>
    </header>
  );
}
