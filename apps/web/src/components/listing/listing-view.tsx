'use client';

import type { CategoryNode, ProductSort } from '@cartizen/contracts';
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Popover } from 'radix-ui';
import { type ReactNode, useOptimistic, useState, useTransition } from 'react';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/cn';
import { count } from '@/lib/format';
import { defaultSort, type Listing, listingHref } from '@/lib/listing';
import { FilterFields, PriceFields } from './filter-fields';
import { FilterSheet } from './filter-sheet';

const SORT_OPTIONS: { value: ProductSort; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'name_asc', label: 'Name' },
];

type Chip = { label: string; without: Listing };

/**
 * Lists the filters that are on, each with the listing that remains when it is removed.
 *
 * @param listing - The listing.
 * @returns The chips.
 */
function activeFilters(listing: Listing): Chip[] {
  const chips: Chip[] = [];
  const rupees = (value: number) => `₹${value.toLocaleString('en-IN')}`;
  const { min, max } = listing;
  if (listing.inStock) {
    chips.push({ label: 'In stock only', without: { ...listing, inStock: false, page: 1 } });
  }
  if (min !== undefined || max !== undefined) {
    const label =
      min === undefined
        ? `Up to ${rupees(max ?? 0)}`
        : max === undefined
          ? `From ${rupees(min)}`
          : `${rupees(min)}–${rupees(max)}`;
    chips.push({ label, without: { ...listing, min: undefined, max: undefined, page: 1 } });
  }
  return chips;
}

const TOOL_PILL =
  'inline-flex h-11 items-center gap-1.5 rounded-full bg-secondary px-4 text-sm font-medium hover:bg-accent lg:h-9';

type ListingViewProps = {
  listing: Listing;
  total: number;
  /** The top-level category, on category pages. */
  parent: CategoryNode | null;
  /** The product tiles. */
  children: ReactNode;
  pagination: ReactNode;
};

/**
 * The toolbar, filters and grid shared by category and search pages. Every choice goes
 * into the address, and the server renders the new results.
 *
 * @param props - The listing, its total, and the rendered tiles and pager.
 * @returns The results area.
 */
export function ListingView({
  listing: loaded,
  total,
  parent,
  children,
  pagination,
}: ListingViewProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Controls follow a choice at once, while the server still works on the results.
  const [listing, setListing] = useOptimistic(loaded);
  const [panelOpen, setPanelOpen] = useState(true);
  const chips = activeFilters(listing);
  const withPanel = parent !== null && panelOpen;

  /**
   * Opens another version of this listing without jumping to the top.
   *
   * @param next - The listing to show.
   * @returns Nothing; the new results load in the background.
   */
  function show(next: Listing): void {
    startTransition(() => {
      setListing(next);
      router.push(listingHref(next), { scroll: false });
    });
  }

  const sortOptions = listing.q
    ? [{ value: 'relevance' as const, label: 'Relevance' }, ...SORT_OPTIONS]
    : SORT_OPTIONS;

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <div className="flex flex-col gap-4 border-y py-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6 lg:border-b-0 lg:pt-4 lg:pb-0">
        <div className="order-2 flex flex-wrap items-center gap-2 lg:order-1 lg:gap-4">
          {parent ? (
            <button
              type="button"
              aria-expanded={panelOpen}
              onClick={() => setPanelOpen(!panelOpen)}
              className="hidden h-11 items-center gap-2 text-[15px] font-medium lg:inline-flex"
            >
              <SlidersHorizontal className="size-[18px]" aria-hidden />
              {panelOpen ? 'Hide filters' : 'Show filters'}
            </button>
          ) : (
            <div className="hidden items-center gap-2 lg:flex">
              <button
                type="button"
                aria-pressed={listing.inStock}
                onClick={() => show({ ...listing, inStock: !listing.inStock, page: 1 })}
                className={cn(
                  TOOL_PILL,
                  'aria-pressed:bg-primary aria-pressed:text-primary-foreground',
                )}
              >
                In stock only
              </button>
              <Popover.Root>
                <Popover.Trigger className={TOOL_PILL}>
                  Price
                  <ChevronDown className="size-4" aria-hidden />
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Content
                    align="start"
                    sideOffset={8}
                    className="z-50 w-72 animate-fade-in rounded-md border bg-popover p-4 shadow-float"
                  >
                    <PriceFields listing={listing} onChange={show} />
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>
            </div>
          )}
          <span role="status" className="num text-[15px] text-muted-foreground">
            {count(total, 'result')}
          </span>
          {chips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              aria-label={`Remove filter: ${chip.label}`}
              onClick={() => show(chip.without)}
              className={cn(TOOL_PILL, 'num')}
            >
              {chip.label}
              <X className="size-3.5" aria-hidden />
            </button>
          ))}
          {chips.length > 1 && (
            <button
              type="button"
              onClick={() =>
                show({ ...listing, min: undefined, max: undefined, inStock: false, page: 1 })
              }
              className="h-11 px-2 text-sm font-medium underline underline-offset-4 lg:h-9"
            >
              Clear all
            </button>
          )}
        </div>
        <div className="order-1 flex items-center gap-2 lg:order-2">
          <FilterSheet listing={listing} parent={parent} active={chips.length} onApply={show} />
          <label htmlFor="sort" className="hidden text-sm font-medium whitespace-nowrap lg:block">
            Sort by
          </label>
          <Select
            id="sort"
            pill
            value={listing.sort ?? defaultSort(listing.q)}
            options={sortOptions}
            onChange={(sort) => show({ ...listing, sort, page: 1 })}
            className="flex-1 lg:w-[220px]"
          />
        </div>
      </div>
      <div className={cn('grid items-start gap-8', withPanel && 'lg:grid-cols-[260px_1fr]')}>
        {withPanel && (
          <aside aria-label="Filters" className="sticky top-4 hidden lg:block">
            <FilterFields name="panel" listing={listing} parent={parent} onChange={show} />
          </aside>
        )}
        <div
          aria-busy={pending}
          className={cn('flex flex-col gap-8 transition-opacity', pending && 'opacity-50')}
        >
          <div
            className={cn(
              'grid grid-cols-2 gap-x-2 gap-y-8 md:grid-cols-3 md:gap-x-3 md:gap-y-10',
              !withPanel && 'xl:grid-cols-4',
            )}
          >
            {children}
          </div>
          {pagination}
        </div>
      </div>
    </div>
  );
}
