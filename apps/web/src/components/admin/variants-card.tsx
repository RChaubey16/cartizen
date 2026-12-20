'use client';

import type { AdminProduct, AdminVariant } from '@cartizen/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Overlay } from '@/components/ui/overlay';
import { Switch } from '@/components/ui/switch';
import { toastError } from '@/components/ui/toast';
import { api } from '@/lib/api/client';
import { ApiError } from '@/lib/api/error';
import { price } from '@/lib/format';
import { Card, type Column, DataTable, LINK } from './parts';
import {
  variantBody,
  VariantFields,
  variantShape,
  type VariantValues,
  variantValues,
} from './variant-fields';

const MAX_VARIANTS = 100;
const VariantSchema = z.object(variantShape);

/**
 * The form inside the variant dialog. It is created anew each time the dialog opens.
 *
 * @param props - The product, the variant to change, if any, and what to do when done.
 * @returns The form.
 */
function VariantForm({
  product,
  variant,
  onDone,
}: {
  product: AdminProduct;
  variant: AdminVariant | undefined;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const last = product.variants.at(-1);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(VariantSchema),
    defaultValues: variantValues(variant, last),
  });

  /**
   * Saves the variant.
   *
   * @param values - The checked values.
   * @returns Resolves once it is saved, or once the problem is shown.
   */
  async function save(values: VariantValues): Promise<void> {
    const body = variantBody(values);
    try {
      await (variant
        ? api('PATCH', `/admin/variants/${variant.id}`, body)
        : api('POST', `/admin/products/${product.id}/variants`, {
            ...body,
            sortOrder: Math.min((last?.sortOrder ?? -1) + 1, 10_000),
            initialStock: Number(values.stock),
          }));
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
      onDone();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'CONFLICT' && /sku/i.test(error.message)) {
        setError('sku', { type: 'taken' }, { shouldFocus: true });
        return;
      }
      toastError('Couldn’t save the variant', error);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.stopPropagation();
        void handleSubmit(save)(event);
      }}
      className="flex flex-col gap-4 text-sm"
    >
      <VariantFields register={register} control={control} errors={errors} withStock={!variant} />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={isSubmitting && 'Saving…'}>
          {variant ? 'Save variant' : 'Add variant'}
        </Button>
      </div>
    </form>
  );
}

/**
 * Adds or changes a variant in a dialog.
 *
 * @param props - The product, the variant to change, if any, and what opens the dialog.
 * @returns The trigger with its dialog.
 */
function VariantDialog({
  product,
  variant,
  trigger,
}: {
  product: AdminProduct;
  variant?: AdminVariant;
  trigger: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Overlay
      side="form"
      title={variant ? `Edit ${variant.sku}` : 'Add a variant'}
      trigger={trigger}
      open={open}
      onOpenChange={setOpen}
    >
      <VariantForm product={product} variant={variant} onDone={() => setOpen(false)} />
    </Overlay>
  );
}

/**
 * Turns the sale of a variant on or off at once.
 *
 * @param props - The variant.
 * @returns The switch.
 */
function ActiveSwitch({ variant }: { variant: AdminVariant }) {
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: (isActive: boolean) => api('PATCH', `/admin/variants/${variant.id}`, { isActive }),
    onError: (error) => toastError('Couldn’t change the variant', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  });
  return (
    <Switch
      label={`Sell ${variant.name}`}
      checked={change.isPending ? change.variables : variant.isActive}
      disabled={change.isPending}
      onChange={(isActive) => change.mutate(isActive)}
    />
  );
}

/**
 * The variants of a product. Each change is saved on its own.
 *
 * @param props - The product.
 * @returns The card.
 */
export function VariantsCard({ product }: { product: AdminProduct }) {
  const columns: Column<AdminVariant>[] = [
    {
      header: 'SKU',
      cell: (variant) => (
        <VariantDialog
          product={product}
          variant={variant}
          trigger={
            <button
              type="button"
              aria-label={`Edit ${variant.sku}`}
              className={`tok min-h-11 whitespace-nowrap lg:min-h-0 ${LINK}`}
            >
              {variant.sku}
            </button>
          }
        />
      ),
    },
    { header: 'Name', cell: (variant) => variant.name },
    {
      header: 'Attributes',
      wide: true,
      cell: (variant) => (
        <ul className="flex flex-wrap gap-1">
          {Object.entries(variant.attributes).map(([name, value]) => (
            <li key={name} className="rounded-sm bg-secondary px-1.5 py-0.5 text-[13px]">
              {name}: {value}
            </li>
          ))}
        </ul>
      ),
    },
    { header: 'Price', right: true, cell: (variant) => price(variant.price) },
    { header: 'Active', cell: (variant) => <ActiveSwitch variant={variant} /> },
    { header: 'Stock', right: true, cell: (variant) => variant.stock },
    {
      header: 'Adjust',
      right: true,
      cell: (variant) => (
        <Link
          href={`/admin/variants/${variant.id}/stock`}
          aria-label={`Adjust stock of ${variant.name}`}
          className={`whitespace-nowrap ${LINK}`}
        >
          Adjust stock
        </Link>
      ),
    },
  ];
  return (
    <Card
      title={
        <>
          Variants{' '}
          <span className="num font-normal text-muted-foreground">
            · {product.variants.length} of up to {MAX_VARIANTS}
          </span>
        </>
      }
      aside={
        <span className="text-[13px] text-muted-foreground">
          Saved right away. Stock changes go through Adjust stock, so they are logged.
        </span>
      }
    >
      <DataTable caption="Variants" columns={columns} rows={product.variants} />
      <div>
        <VariantDialog
          product={product}
          trigger={
            <Button
              variant="secondary"
              size="sm"
              disabled={product.variants.length >= MAX_VARIANTS}
            >
              <Plus className="size-4" aria-hidden />
              Add variant
            </Button>
          }
        />
      </div>
    </Card>
  );
}
