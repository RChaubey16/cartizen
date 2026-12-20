import type { Metadata } from 'next';
import { ChevronRight, Search } from 'lucide-react';
import Link from 'next/link';
import { Results } from '@/components/listing/results';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { getCategories, getProducts } from '@/lib/api/server';
import { type Listing, listingQuery, parseListing } from '@/lib/listing';

/**
 * Names what the page lists.
 *
 * @param listing - The listing.
 * @returns The search words in quotes, or the name of the list.
 */
function heading(listing: Listing): string {
  if (listing.q) return `“${listing.q}”`;
  return listing.featured ? 'Featured' : 'All products';
}

/**
 * Names the page after the search. Result pages are kept out of search engines.
 *
 * @param props - The query parameters.
 * @returns The page's metadata.
 */
export async function generateMetadata({ searchParams }: PageProps<'/search'>): Promise<Metadata> {
  return {
    title: heading(parseListing(await searchParams)),
    robots: { index: false, follow: true },
  };
}

/**
 * Search results; without search words it lists every product.
 *
 * @param props - The query parameters.
 * @returns The page.
 */
export default async function SearchPage({ searchParams }: PageProps<'/search'>) {
  const listing = parseListing(await searchParams);
  const [products, categories] = await Promise.all([
    getProducts(listingQuery(listing)),
    getCategories(),
  ]);
  const filtered = listing.inStock || listing.min !== undefined || listing.max !== undefined;
  const nothingFound = products.total === 0 && !filtered;

  return (
    <div className="page flex flex-col gap-5 pt-6 lg:gap-6 lg:pt-8">
      <div className="flex flex-col gap-2">
        {listing.q && <p className="text-[15px] text-muted-foreground">Search results</p>}
        <h1 className="text-h1 break-words xl:text-[64px]">{heading(listing)}</h1>
      </div>
      {nothingFound ? (
        <>
          <EmptyState
            icon={Search}
            title="No results"
            action={
              <Button asChild variant="outline">
                <Link href="/search">Clear search</Link>
              </Button>
            }
          >
            Nothing matches {heading(listing)}. Check the spelling, use fewer words, or browse a
            category.
          </EmptyState>
          <nav aria-label="Browse a category">
            <p className="pt-2 pb-1 text-[15px] font-semibold">Browse a category</p>
            {categories.map((category) => (
              <Link
                key={category.id}
                href={`/categories/${category.slug}`}
                className="flex min-h-16 items-center justify-between border-b text-lg font-bold tracking-[-0.02em] hover:underline"
              >
                {category.name}
                <ChevronRight className="size-5" aria-hidden />
              </Link>
            ))}
          </nav>
        </>
      ) : (
        <Results listing={listing} products={products} categories={categories} parent={null} />
      )}
    </div>
  );
}
