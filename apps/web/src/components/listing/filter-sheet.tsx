'use client';

import type { CategoryNode, ProductListResponse } from '@cartizen/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Overlay } from '@/components/ui/overlay';
import { api } from '@/lib/api/client';
import { count } from '@/lib/format';
import { type Listing, listingQuery } from '@/lib/listing';
import { FilterFields } from './filter-fields';

type FilterSheetProps = {
  listing: Listing;
  parent: CategoryNode | null;
  /** How many filters are on. */
  active: number;
  onApply: (listing: Listing) => void;
};

/**
 * The filters for phones and tablets. Changes wait until "Show results" is pressed, and
 * the button says how many there will be.
 *
 * @param props - The current listing and what to do with the new one.
 * @returns The filter button with its sheet, hidden from 1024 px.
 */
export function FilterSheet({ listing, parent, active, onApply }: FilterSheetProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(listing);
  const query = new URLSearchParams(listingQuery({ ...draft, page: 1 }, 1)).toString();
  const { data } = useQuery({
    queryKey: ['product-count', query],
    queryFn: () => api<ProductListResponse>('GET', `/products?${query}`),
    enabled: open,
    placeholderData: keepPreviousData,
  });

  return (
    <Overlay
      side="bottom"
      title="Filters"
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(listing);
        setOpen(next);
      }}
      trigger={
        <Button variant="secondary" className="h-11 px-4 text-[15px] lg:hidden">
          <SlidersHorizontal className="size-4" aria-hidden />
          Filters
          {active > 0 && (
            <span className="num rounded-full bg-primary px-2 text-xs leading-5 text-primary-foreground">
              {active}
            </span>
          )}
        </Button>
      }
      footer={
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="px-6"
            onClick={() =>
              setDraft({ ...draft, min: undefined, max: undefined, inStock: false, page: 1 })
            }
          >
            Clear all
          </Button>
          <Button
            className="flex-1"
            onClick={() => {
              setOpen(false);
              onApply({ ...draft, page: 1 });
            }}
          >
            {data ? `Show ${count(data.total, 'result')}` : 'Show results'}
          </Button>
        </div>
      }
    >
      <FilterFields name="sheet" listing={draft} parent={parent} onChange={setDraft} />
    </Overlay>
  );
}
