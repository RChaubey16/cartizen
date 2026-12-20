'use client';

import type { AdminProduct, ProductStatus } from '@cartizen/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { StatusBadge } from '@/components/ui/status-badge';
import { toastError } from '@/components/ui/toast';
import { api } from '@/lib/api/client';
import { Card } from './parts';

/**
 * Publishes, unpublishes or archives a product.
 *
 * @param props - The product.
 * @returns The card.
 */
export function StatusCard({ product }: { product: AdminProduct }) {
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: (status: ProductStatus) =>
      api<AdminProduct>('POST', `/admin/products/${product.id}/status`, { status }),
    onError: (error) => toastError('Couldn’t change the status', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  });
  const { status } = product;
  return (
    <Card title="Status">
      <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
        <StatusBadge product={status} />
        {status === 'ACTIVE' ? 'Visible in the shop' : 'Not visible in the shop'}
      </p>
      <div className="flex flex-col gap-2">
        {status === 'DRAFT' && (
          <Button
            size="sm"
            loading={change.isPending && change.variables === 'ACTIVE' && 'Publishing…'}
            onClick={() => change.mutate('ACTIVE')}
          >
            Publish
          </Button>
        )}
        {status !== 'DRAFT' && (
          <Button
            size="sm"
            variant="outline"
            loading={change.isPending && change.variables === 'DRAFT' && 'Saving…'}
            onClick={() => change.mutate('DRAFT')}
          >
            Back to draft
          </Button>
        )}
        {status !== 'ARCHIVED' && (
          <ConfirmDialog
            trigger={
              <Button size="sm" variant="outline">
                Archive
              </Button>
            }
            title={`Archive “${product.name}”?`}
            description="It leaves the shop and can’t be bought. You can bring it back as a draft."
            cancelLabel="Keep product"
            confirmLabel="Archive product"
            busyLabel="Archiving…"
            onConfirm={() => change.mutateAsync('ARCHIVED')}
          />
        )}
      </div>
      <p className="text-[13px] text-muted-foreground">
        Either state can be archived; an archived product goes back to Draft. Products can’t be
        deleted.
      </p>
    </Card>
  );
}
