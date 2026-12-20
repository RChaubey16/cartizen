import type { ProductSort } from '@cartizen/contracts';

export const PAGE_SIZE = 12;

const SORTS: readonly ProductSort[] = [
  'relevance',
  'newest',
  'price_asc',
  'price_desc',
  'name_asc',
];
/** The API's highest price filter, in whole units. */
const MAX_PRICE = 21_474_836;

/** What a listing shows. It lives in the address, so it survives reloads and can be shared. */
export type Listing = {
  /** A category's slug; a listing without one is the search page. */
  category?: string | undefined;
  q?: string | undefined;
  /** Prices in whole rupees, as people type them. */
  min?: number | undefined;
  max?: number | undefined;
  inStock: boolean;
  featured: boolean;
  /** Left out when it is the default order. */
  sort?: ProductSort | undefined;
  page: number;
};

export type SearchParams = Record<string, string | string[] | undefined>;

/**
 * Reads a whole number typed by a person or found in an address.
 *
 * @param text - The text; thousands separators are fine.
 * @param max - The highest number allowed.
 * @returns The number, or undefined when it isn't one.
 */
export function parseWhole(text: string | undefined, max = MAX_PRICE): number | undefined {
  const digits = text?.replace(/[,\s]/g, '') ?? '';
  if (!/^\d{1,9}$/.test(digits)) return undefined;
  const value = Number(digits);
  return value <= max ? value : undefined;
}

/**
 * Reads a listing from the address. Values that make no sense are dropped, so an old or
 * mistyped link still opens.
 *
 * @param params - The query parameters.
 * @param category - The category's slug, on a category page.
 * @returns The listing.
 */
export function parseListing(params: SearchParams, category?: string): Listing {
  const text = (name: string) => {
    const value = params[name];
    return Array.isArray(value) ? value[0] : value;
  };
  const q = text('q')?.trim().slice(0, 100) || undefined;
  const min = parseWhole(text('min'));
  const max = parseWhole(text('max'));
  const validRange = min === undefined || max === undefined || min <= max;
  const sort = SORTS.find((option) => option === text('sort'));
  return {
    category,
    q,
    min: validRange ? min : undefined,
    max: validRange ? max : undefined,
    inStock: text('inStock') === 'true',
    featured: text('featured') === 'true',
    sort: sort === defaultSort(q) || (sort === 'relevance' && !q) ? undefined : sort,
    page: parseWhole(text('page'), 100_000) || 1,
  };
}

/**
 * Tells the order used when none is chosen.
 *
 * @param q - The search words, if any.
 * @returns Relevance for a search, otherwise newest first.
 */
export function defaultSort(q: string | undefined): ProductSort {
  return q ? 'relevance' : 'newest';
}

/**
 * Builds the address of a listing.
 *
 * @param listing - The listing.
 * @returns The path and query.
 */
export function listingHref(listing: Listing): string {
  const params = new URLSearchParams();
  if (listing.q) params.set('q', listing.q);
  if (listing.featured) params.set('featured', 'true');
  if (listing.min !== undefined) params.set('min', String(listing.min));
  if (listing.max !== undefined) params.set('max', String(listing.max));
  if (listing.inStock) params.set('inStock', 'true');
  if (listing.sort && listing.sort !== defaultSort(listing.q)) params.set('sort', listing.sort);
  if (listing.page > 1) params.set('page', String(listing.page));
  const query = params.toString();
  const path = listing.category ? `/categories/${listing.category}` : '/search';
  return query ? `${path}?${query}` : path;
}

/**
 * Translates a listing into the API's query parameters.
 *
 * @param listing - The listing.
 * @param pageSize - Products per page.
 * @returns The parameters of GET /products.
 */
export function listingQuery(listing: Listing, pageSize = PAGE_SIZE): Record<string, string> {
  return {
    ...(listing.category ? { category: listing.category } : {}),
    ...(listing.q ? { q: listing.q } : {}),
    ...(listing.featured ? { featured: 'true' } : {}),
    ...(listing.min === undefined ? {} : { minPrice: String(listing.min * 100) }),
    ...(listing.max === undefined ? {} : { maxPrice: String(listing.max * 100) }),
    ...(listing.inStock ? { inStockOnly: 'true' } : {}),
    sort: listing.sort ?? defaultSort(listing.q),
    page: String(listing.page),
    pageSize: String(pageSize),
  };
}

/**
 * Lists the page numbers to offer: the first, the last, and those around the current one.
 *
 * @param page - The current page.
 * @param pages - How many pages there are.
 * @returns Page numbers, with null where some are left out.
 */
export function pageNumbers(page: number, pages: number): (number | null)[] {
  const shown = Array.from({ length: pages }, (_, index) => index + 1).filter(
    (number) => number === 1 || number === pages || Math.abs(number - page) <= 1,
  );
  return shown.flatMap((number, index) => {
    const previous = shown[index - 1] ?? 0;
    return number - previous > 1 ? [null, number] : [number];
  });
}
