import type { Money } from '@cartizen/contracts';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ProductImage } from '@/components/product/product-image';
import { optionText, price } from '@/lib/format';

export type Line = {
  variantId: string;
  productSlug: string;
  productName: string;
  attributes: Record<string, string>;
  imageUrl: string | null;
  unitPrice: Money;
  quantity: number;
  lineTotal: Money;
};

type LineItemsProps = {
  items: Line[];
  /** Links names to their products. */
  linked?: boolean;
  /** Adds a note under a line, e.g. a changed price. */
  note?: (line: Line) => ReactNode;
};

/**
 * The products of an order or checkout, for reading only.
 *
 * @param props - The lines.
 * @returns The list.
 */
export function LineItems({ items, linked = false, note }: LineItemsProps) {
  return (
    <ul>
      {items.map((line) => (
        <li key={line.variantId} className="flex gap-3.5 border-b py-4">
          <ProductImage
            image={line.imageUrl ? { url: line.imageUrl, altText: '' } : null}
            sizes="80px"
            className="size-20 shrink-0 text-[0px] [&_svg]:size-5"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm text-muted-foreground">
            <div className="flex justify-between gap-4 text-[15px] text-foreground">
              {linked ? (
                <Link
                  href={`/products/${line.productSlug}`}
                  className="min-w-0 font-semibold break-words underline-offset-4 hover:underline"
                >
                  {line.productName}
                </Link>
              ) : (
                <span className="min-w-0 font-semibold break-words">{line.productName}</span>
              )}
              <span className="num shrink-0 font-medium">{price(line.lineTotal)}</span>
            </div>
            <span>{optionText(line.attributes)}</span>
            <span className="num">
              Qty {line.quantity}
              {line.quantity > 1 && ` · ${price(line.unitPrice)} each`}
            </span>
            {note?.(line)}
          </div>
        </li>
      ))}
    </ul>
  );
}
