'use client';

import {
  type InventoryAdjustment,
  ManualAdjustmentReasonSchema,
  type ManualAdjustmentReason,
  MAX_STOCK_QUANTITY,
} from '@cartizen/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { LoadState } from '@/components/ui/load-state';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { toastError } from '@/components/ui/toast';
import { useAdminVariant, useStockHistory } from '@/lib/api/admin';
import { api } from '@/lib/api/client';
import { signed, words } from '@/lib/audit';
import { dateTime } from '@/lib/format';
import { useQueryState } from '@/lib/use-query-state';
import { AdminPage, Card, type Column, DataTable, LINK, SMALL_FIELD } from './parts';

const COLUMNS: Column<InventoryAdjustment>[] = [
  {
    header: 'When',
    cell: (row) => <span className="whitespace-nowrap">{dateTime(row.createdAt)}</span>,
  },
  {
    header: 'Change',
    right: true,
    cell: (row) => <span className="font-semibold">{signed(row.delta)}</span>,
  },
  { header: 'Quantity after', right: true, cell: (row) => row.quantityAfter },
  { header: 'Reason', cell: (row) => words(row.reason) },
  {
    header: 'Order',
    cell: (row) =>
      row.orderId ? (
        <Link href={`/admin/orders/${row.orderId}`} className={`whitespace-nowrap ${LINK}`}>
          View order
        </Link>
      ) : (
        '—'
      ),
  },
  { header: 'Who', cell: (row) => row.actor?.name ?? 'System' },
  {
    header: 'Note',
    cell: (row) => (
      <span className="block min-w-32 break-words text-muted-foreground">{row.note ?? '—'}</span>
    ),
  },
];

/**
 * Adds or removes stock.
 *
 * @param props - The variant's id and its stock now.
 * @returns The form.
 */
function AdjustForm({ variantId, stock }: { variantId: string; stock: number }) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(true);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState<ManualAdjustmentReason>('RESTOCK');
  const [note, setNote] = useState('');
  const units = /^\d+$/.test(amount) ? Number(amount) : 0;
  const tooMany = !adding && units > stock;
  const valid = units > 0 && units <= MAX_STOCK_QUANTITY && !tooMany;

  const adjust = useMutation({
    mutationFn: () =>
      api<InventoryAdjustment>('POST', `/admin/variants/${variantId}/inventory-adjustments`, {
        delta: adding ? units : -units,
        reason,
        ...(note.trim() ? { note: note.trim() } : {}),
      }),
    onSuccess: ({ quantityAfter }) => {
      setAmount('');
      setNote('');
      toast.success('Stock adjusted', { description: `There are now ${quantityAfter}.` });
    },
    onError: (error) => toastError('Couldn’t adjust the stock', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid && !adjust.isPending) adjust.mutate();
      }}
    >
      <div role="group" aria-label="Direction" className="flex rounded-full bg-secondary p-1">
        {[true, false].map((value) => (
          <button
            key={String(value)}
            type="button"
            aria-pressed={adding === value}
            onClick={() => {
              setAdding(value);
              setReason(value ? 'RESTOCK' : 'DAMAGE');
            }}
            className="min-h-10 flex-1 rounded-full font-medium aria-pressed:bg-primary aria-pressed:text-primary-foreground lg:min-h-8"
          >
            {value ? 'Add' : 'Remove'}
          </button>
        ))}
      </div>
      <Field
        label="Amount"
        inputMode="numeric"
        autoComplete="off"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        error={
          tooMany
            ? `There are only ${stock}.`
            : amount && units === 0
              ? 'Enter a whole number above 0.'
              : units > MAX_STOCK_QUANTITY
                ? 'That is more than the limit.'
                : undefined
        }
        className={SMALL_FIELD}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="reason" className="font-semibold">
          Reason
        </label>
        <Select
          id="reason"
          className={SMALL_FIELD}
          value={reason}
          onChange={setReason}
          options={ManualAdjustmentReasonSchema.options.map((value) => ({
            value,
            label: words(value),
          }))}
        />
      </div>
      <Field
        label="Note (optional)"
        maxLength={500}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        className={SMALL_FIELD}
      />
      {valid && (
        <p className="num flex items-center gap-2 rounded-md bg-secondary px-3 py-2">
          {stock}
          <ArrowRight className="size-3.5" aria-label="becomes" />
          {adding ? stock + units : stock - units}
          <span className="ml-auto text-muted-foreground">after saving</span>
        </p>
      )}
      <Button type="submit" size="sm" disabled={!valid} loading={adjust.isPending && 'Saving…'}>
        Save adjustment
      </Button>
    </form>
  );
}

/**
 * A variant's stock, with a form to adjust it and its history.
 *
 * @param props - The variant's id and the page of the history.
 * @returns The page.
 */
export function StockView({ variantId, page }: { variantId: string; page: number }) {
  const { href } = useQueryState();
  const { data: variant, error, refetch } = useAdminVariant(variantId);
  const history = useStockHistory(variantId, page);
  const products = { href: '/admin/products', label: 'Products' };
  if (!variant) {
    return (
      <AdminPage title="Stock" trail={[products, { label: 'Stock' }]}>
        <LoadState what="The variant" error={error} onRetry={refetch} />
      </AdminPage>
    );
  }
  const { product } = variant;
  return (
    <AdminPage
      trail={[
        products,
        { href: `/admin/products/${product.id}`, label: product.name },
        { label: variant.name },
      ]}
      title={
        <span>
          Stock · <span className="tok">{variant.sku}</span>
        </span>
      }
    >
      <div className="grid items-start gap-4 lg:grid-cols-[300px_1fr] lg:gap-6">
        <div className="flex flex-col gap-4">
          <Card title="Current quantity">
            <span className="num text-5xl leading-none font-extrabold tracking-[-0.04em]">
              {variant.stock.toLocaleString('en-IN')}
            </span>
          </Card>
          <Card title="Adjust stock">
            <AdjustForm variantId={variantId} stock={variant.stock} />
          </Card>
        </div>
        <Card title="History">
          {!history.data ? (
            <LoadState
              what="The history"
              error={history.error}
              onRetry={history.refetch}
              rows="h-10"
            />
          ) : history.data.items.length > 0 ? (
            <div>
              <DataTable
                caption="Stock history"
                columns={COLUMNS}
                rows={history.data.items}
                busy={history.isPlaceholderData}
              />
              <Pagination
                page={page}
                pageSize={10}
                total={history.data.total}
                href={(target) => href({ page: String(target) })}
              />
            </div>
          ) : (
            <p className="text-muted-foreground">Nothing has changed yet.</p>
          )}
        </Card>
      </div>
    </AdminPage>
  );
}
