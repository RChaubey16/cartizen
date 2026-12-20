'use client';

import type { Order } from '@cartizen/contracts';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toastError } from '@/components/ui/toast';
import { api } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queries';

/**
 * Cancels an unpaid order after asking.
 *
 * @param props - The order's id, and the button that asks.
 * @returns The button with its dialog.
 */
export function CancelOrder({ orderId, trigger }: { orderId: string; trigger: ReactNode }) {
  const queryClient = useQueryClient();

  /**
   * Cancels the order, which releases its items.
   *
   * @returns Resolves once it is cancelled; rejects after showing what went wrong.
   */
  async function cancel(): Promise<void> {
    try {
      const updated = await api<Order>('POST', `/orders/${orderId}/cancel`, {});
      queryClient.setQueryData(queryKeys.order(orderId), updated);
      void queryClient.invalidateQueries({ queryKey: ['orders', 'list'] });
    } catch (error) {
      toastError('Couldn’t cancel the order', error);
      throw error;
    }
  }

  return (
    <ConfirmDialog
      trigger={trigger}
      title="Cancel this order?"
      description="Your items are released for others to buy. This can’t be undone."
      cancelLabel="Keep order"
      confirmLabel="Cancel order"
      busyLabel="Cancelling…"
      onConfirm={cancel}
    />
  );
}
