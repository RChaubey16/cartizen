'use client';

import type { AdminProduct } from '@cartizen/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { toastError } from '@/components/ui/toast';
import { api } from '@/lib/api/client';
import { ApiError } from '@/lib/api/error';
import { AdminPage, Card } from './parts';
import { type Details, DetailsFields, detailsShape } from './product-fields';
import { variantBody, VariantFields, variantShape, variantValues } from './variant-fields';

const DetailsSchema = z.object(detailsShape);
const VariantSchema = z.object(variantShape);

/**
 * Creates a draft with its first variant. More variants and images are added in the editor.
 *
 * @returns The page.
 */
export function NewProductView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const details = useForm({
    resolver: zodResolver(DetailsSchema),
    defaultValues: { name: '', slug: '', description: '', categoryId: '', isFeatured: false },
  });
  const variant = useForm({
    resolver: zodResolver(VariantSchema),
    defaultValues: variantValues(),
  });
  const busy = details.formState.isSubmitting;

  /**
   * Creates the product and opens it in the editor.
   *
   * @param values - The checked details.
   * @returns Resolves once the editor opens, or once the problem is shown.
   */
  async function create({ slug, ...values }: Details): Promise<void> {
    if (!(await variant.trigger(undefined, { shouldFocus: true }))) return;
    const first = VariantSchema.parse(variant.getValues());
    try {
      const product = await api<AdminProduct>('POST', '/admin/products', {
        ...values,
        ...(slug ? { slug } : {}),
        variants: [{ ...variantBody(first), initialStock: Number(first.stock) }],
      });
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      router.replace(`/admin/products/${product.id}`);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'CONFLICT') {
        toastError('Use another slug or SKU', error);
        return;
      }
      toastError('Couldn’t create the product', error);
    }
  }

  return (
    <AdminPage
      title="New product"
      trail={[{ href: '/admin/products', label: 'Products' }, { label: 'New' }]}
    >
      <form
        noValidate
        onSubmit={(event) => {
          // Shows the problems of both parts at once.
          if (!details.formState.isValid) void variant.trigger();
          void details.handleSubmit(create)(event);
        }}
        className="flex max-w-3xl flex-col gap-4"
      >
        <Card title="Details">
          <DetailsFields
            register={details.register}
            control={details.control}
            errors={details.formState.errors}
            slugHint="Made from the name when left empty."
          />
        </Card>
        <Card title="First variant">
          <VariantFields
            register={variant.register}
            control={variant.control}
            errors={variant.formState.errors}
            withStock
          />
        </Card>
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" size="sm" loading={busy && 'Creating…'}>
            Create draft
          </Button>
          <span className="text-muted-foreground">
            A draft isn’t visible in the shop. You add images and more variants next.
          </span>
        </div>
      </form>
    </AdminPage>
  );
}
