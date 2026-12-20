import type { Money } from '@cartizen/contracts';
import { count, price } from '@/lib/format';

type TotalsProps = {
  itemCount: number;
  subtotal: Money;
  /** Left out where shipping isn't known yet; it is free today. */
  shipping?: Money;
  total: Money;
};

/**
 * Subtotal, shipping and total.
 *
 * @param props - The amounts.
 * @returns The list of amounts.
 */
export function Totals({ itemCount, subtotal, shipping, total }: TotalsProps) {
  return (
    <dl className="flex flex-col gap-1.5">
      <div className="flex justify-between gap-4">
        <dt>Subtotal · {count(itemCount, 'item')}</dt>
        <dd className="num">{price(subtotal)}</dd>
      </div>
      <div className="flex justify-between gap-4">
        <dt>Shipping</dt>
        <dd className="num">{shipping && shipping.amount > 0 ? price(shipping) : 'Free'}</dd>
      </div>
      <div className="mt-2 flex justify-between gap-4 border-t pt-3.5 text-lg font-bold">
        <dt>Total</dt>
        <dd className="num">{price(total)}</dd>
      </div>
    </dl>
  );
}
