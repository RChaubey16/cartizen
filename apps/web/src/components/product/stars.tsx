import { Star } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Five stars, filled up to the rating. Always show the number next to them, or pass a label.
 *
 * @param props - The rating, and a text for screen readers when no number is shown.
 * @returns The stars.
 */
export function Stars({ rating, label }: { rating: number; label?: string }) {
  return (
    <span className="flex gap-0.5">
      {label && <span className="sr-only">{label}</span>}
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          aria-hidden
          className={cn(
            'size-4 fill-foreground text-foreground',
            star > Math.round(rating) && 'fill-transparent text-input',
          )}
        />
      ))}
    </span>
  );
}
