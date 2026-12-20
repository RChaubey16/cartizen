'use client';

import type { CartItem } from '@cartizen/contracts';
import { CircleAlert, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { ProductImage } from '@/components/product/product-image';
import { Stepper } from '@/components/ui/stepper';
import { lineLimit, useChangeLine } from '@/lib/api/cart';
import { cn } from '@/lib/cn';
import { optionText, price } from '@/lib/format';

/**
 * Explains why a line can't be bought and what to do about it.
 *
 * @param props - The cart line.
 * @returns The message, or nothing when the line is fine.
 */
function Issue({ item }: { item: CartItem }) {
  if (!item.issue) return null;
  const limit = item.issue === 'UNAVAILABLE' ? 0 : lineLimit(item);
  const fixable = limit > 0;
  const Icon = fixable ? TriangleAlert : CircleAlert;
  return (
    <p
      className={cn(
        'flex items-start gap-1.5 text-sm font-medium',
        fixable ? 'text-warning' : 'text-destructive',
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      {fixable
        ? `Only ${limit} left. Lower the quantity to continue.`
        : item.issue === 'UNAVAILABLE'
          ? 'No longer available. Remove it to continue.'
          : 'Out of stock. Remove it to continue.'}
    </p>
  );
}

type CartLineProps = {
  item: CartItem;
  /** Smaller image, for the drawer. */
  compact?: boolean;
  /** Points out the line that was just added. */
  highlighted?: boolean;
  onNavigate?: () => void;
};

/**
 * One product in the cart, with its quantity and a way to remove it.
 *
 * @param props - The line and how to show it.
 * @returns The list item.
 */
export function CartLine({
  item,
  compact = false,
  highlighted = false,
  onNavigate,
}: CartLineProps) {
  const change = useChangeLine();
  const limit = item.issue === 'UNAVAILABLE' ? 0 : lineLimit(item);
  return (
    <li
      className={cn(
        'flex gap-3.5 border-b py-5 md:gap-5',
        highlighted && '-mx-3 rounded-md border-transparent bg-secondary px-3',
      )}
    >
      <ProductImage
        image={item.image && { url: item.image.url, altText: '' }}
        sizes="120px"
        className={cn('size-[88px] shrink-0', !compact && 'lg:size-[120px]')}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex justify-between gap-4">
          <Link
            href={`/products/${item.productSlug}?variant=${item.variantId}`}
            onClick={onNavigate}
            className="min-w-0 leading-snug font-semibold break-words underline-offset-4 hover:underline"
          >
            {item.productName}
          </Link>
          {item.issue ? (
            <span className="shrink-0 text-[15px] text-muted-foreground">Not counted</span>
          ) : (
            <span className="num shrink-0 font-medium">{price(item.lineTotal)}</span>
          )}
        </div>
        <span className="text-[15px] text-muted-foreground">{optionText(item.attributes)}</span>
        <span className="num text-[15px] text-muted-foreground">{price(item.unitPrice)} each</span>
        <Issue item={item} />
        <div className="mt-1 flex items-center gap-4">
          {limit > 0 && (
            <Stepper
              compact
              label={`Quantity of ${item.productName}`}
              value={item.quantity}
              max={limit}
              onChange={(quantity) =>
                // From 5 with only 2 left, one press goes straight to 2.
                change.mutate({ itemId: item.id, quantity: Math.min(quantity, limit) })
              }
            />
          )}
          <button
            type="button"
            aria-label={`Remove ${item.productName}`}
            onClick={() => change.mutate({ itemId: item.id, quantity: 0 })}
            className="min-h-11 text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}
