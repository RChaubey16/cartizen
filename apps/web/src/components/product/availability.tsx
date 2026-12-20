import type { Availability as Status } from '@cartizen/contracts';
import { Ban, Check, TriangleAlert } from 'lucide-react';

type AvailabilityProps = {
  availability: Status;
  quantityRemaining: number | null;
  /** Replaces "Out of stock", e.g. "Out of stock in every option". */
  soldOutText?: string;
};

/**
 * Says in words, with an icon, whether something can be bought.
 *
 * @param props - The stock status, and the units left when stock is low.
 * @returns The line of text.
 */
export function Availability({
  availability,
  quantityRemaining,
  soldOutText = 'Out of stock',
}: AvailabilityProps) {
  const row = 'flex items-center gap-2 text-[15px] font-semibold';
  if (availability === 'OUT_OF_STOCK') {
    return (
      <span className={`${row} text-destructive`}>
        <Ban className="size-[18px]" aria-hidden />
        {soldOutText}
      </span>
    );
  }
  if (availability === 'LOW_STOCK') {
    return (
      <span className={`${row} text-warning`}>
        <TriangleAlert className="size-[18px]" aria-hidden />
        Low stock{quantityRemaining !== null && ` · only ${quantityRemaining} left`}
      </span>
    );
  }
  return (
    <span className={`${row} text-success`}>
      <Check className="size-[18px]" aria-hidden />
      In stock
    </span>
  );
}
