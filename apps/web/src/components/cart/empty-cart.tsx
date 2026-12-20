import { ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

/**
 * Shown when nothing is in the cart.
 *
 * @param props - What to do when the visitor goes shopping, e.g. close the drawer.
 * @returns The panel.
 */
export function EmptyCart({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <EmptyState
      icon={ShoppingBag}
      title="Your cart is empty"
      action={
        <Button asChild>
          <Link href="/search" onClick={onNavigate}>
            Start shopping
          </Link>
        </Button>
      }
    >
      Have a look around, or let an agent fill it for you.
    </EmptyState>
  );
}
