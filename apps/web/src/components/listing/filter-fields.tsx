'use client';

import type { CategoryNode } from '@cartizen/contracts';
import { ChevronDown } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Choice } from '@/components/ui/choice';
import { Field, FieldError } from '@/components/ui/field';
import { type Listing, parseWhole } from '@/lib/listing';

type FilterProps = {
  listing: Listing;
  onChange: (listing: Listing) => void;
};

/**
 * The lowest and highest price. A change counts when the field is left or Enter is pressed.
 *
 * @param props - The listing and what to do on change.
 * @returns Both fields, with one message when the range is the wrong way round.
 */
export function PriceFields({ listing, onChange }: FilterProps) {
  const [min, setMin] = useState(listing.min?.toLocaleString('en-IN') ?? '');
  const [max, setMax] = useState(listing.max?.toLocaleString('en-IN') ?? '');
  const [error, setError] = useState<string>();
  const [applied, setApplied] = useState({ min: listing.min, max: listing.max });

  // Follow changes made elsewhere, such as "Clear all". Our own changes are already in the
  // fields, and must not disturb someone typing in the other one.
  if (listing.min !== applied.min || listing.max !== applied.max) {
    setApplied({ min: listing.min, max: listing.max });
    setMin(listing.min?.toLocaleString('en-IN') ?? '');
    setMax(listing.max?.toLocaleString('en-IN') ?? '');
    setError(undefined);
  }

  /**
   * Applies the range if it makes sense, and says what is wrong if it doesn't.
   *
   * @returns Nothing; the listing or the message changes.
   */
  function commit(): void {
    const low = parseWhole(min);
    const high = parseWhole(max);
    if ((min.trim() && low === undefined) || (max.trim() && high === undefined)) {
      setError('Use whole rupees, such as 2,000.');
      return;
    }
    if (low !== undefined && high !== undefined && low > high) {
      setError('Minimum must be lower than maximum.');
      return;
    }
    setError(undefined);
    if (low !== listing.min || high !== listing.max) {
      setApplied({ min: low, max: high });
      onChange({ ...listing, min: low, max: high, page: 1 });
    }
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        commit();
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        {[
          { label: 'Min', value: min, set: setMin },
          { label: 'Max', value: max, set: setMax },
        ].map((field) => (
          <Field
            key={field.label}
            label={field.label}
            aria-label={`${field.label === 'Min' ? 'Lowest' : 'Highest'} price in rupees`}
            prefix="₹"
            inputMode="numeric"
            autoComplete="off"
            value={field.value}
            onChange={(event) => field.set(event.target.value)}
            onBlur={commit}
            {...(error ? { className: 'border-destructive' } : {})}
          />
        ))}
      </div>
      {/* Lets Enter submit the form. */}
      <button type="submit" hidden />
      <div role="status">{error && <FieldError>{error}</FieldError>}</div>
    </form>
  );
}

/**
 * One group of filters that can be folded away.
 *
 * @param props - The heading and the filters.
 * @returns The group.
 */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details open className="group border-b py-4 last:border-b-0">
      <summary className="flex min-h-11 list-none items-center justify-between font-semibold lg:min-h-8 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="size-5 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pt-3">{children}</div>
    </details>
  );
}

type FilterFieldsProps = FilterProps & {
  /** The top-level category whose subcategories can be chosen; null on the search page. */
  parent: CategoryNode | null;
  /** Keeps radio names apart when the panel and the sheet are both on the page. */
  name: string;
};

/**
 * All filters: subcategory, price and availability.
 *
 * @param props - The listing, the category to choose within, and what to do on change.
 * @returns The filter groups.
 */
export function FilterFields({ listing, onChange, parent, name }: FilterFieldsProps) {
  return (
    <div>
      {parent && parent.children.length > 0 && (
        <Group title="Subcategory">
          {[{ ...parent, name: `All ${parent.name}` }, ...parent.children].map((category) => (
            <Choice
              key={category.id}
              type="radio"
              name={`${name}-category`}
              checked={listing.category === category.slug}
              onChange={() => onChange({ ...listing, category: category.slug, page: 1 })}
            >
              {category.name}
              <span className="num ml-auto text-sm text-muted-foreground">
                {category.productCount}
              </span>
            </Choice>
          ))}
        </Group>
      )}
      <Group title="Price">
        <PriceFields listing={listing} onChange={onChange} />
      </Group>
      <Group title="Availability">
        <Choice
          type="checkbox"
          checked={listing.inStock}
          onChange={(event) => onChange({ ...listing, inStock: event.target.checked, page: 1 })}
        >
          In stock only
        </Choice>
      </Group>
    </div>
  );
}
