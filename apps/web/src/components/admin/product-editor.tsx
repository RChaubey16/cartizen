'use client';

import { type AdminImage, type AdminProduct, CreateImageRequestSchema } from '@cartizen/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import {
  type Control,
  Controller,
  type UseFormRegister,
  useFieldArray,
  useForm,
  useWatch,
} from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { ProductImage } from '@/components/product/product-image';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { LoadState } from '@/components/ui/load-state';
import { Select } from '@/components/ui/select';
import { StatusBadge } from '@/components/ui/status-badge';
import { toastError } from '@/components/ui/toast';
import { useAdminProduct } from '@/lib/api/admin';
import { api } from '@/lib/api/client';
import { ApiError } from '@/lib/api/error';
import { count } from '@/lib/format';
import { AdminPage, Card, SMALL_FIELD } from './parts';
import { type Details, DetailsFields, detailsShape } from './product-fields';
import { StatusCard } from './status-card';
import { VariantsCard } from './variants-card';

const MAX_IMAGES = 30;
const ALL = 'all';

const EditorSchema = z.object({
  ...detailsShape,
  slug: detailsShape.slug.refine((slug) => slug !== ''),
  images: z.array(
    z.object({
      /** Empty for an image that isn't saved yet. */
      imageId: z.string(),
      url: CreateImageRequestSchema.shape.url,
      altText: z.string().trim().max(300),
      sortOrder: z.number().int().min(0).max(10_000),
      variantId: z.string(),
    }),
  ),
});
type Values = z.output<typeof EditorSchema>;
type ImageValues = Values['images'][number];

/**
 * Fills the form from the saved product.
 *
 * @param product - The product.
 * @returns The form's values.
 */
function valuesOf(product: AdminProduct): Values {
  const { name, slug, description, category, isFeatured } = product;
  return {
    name,
    slug,
    description,
    isFeatured,
    categoryId: category.id,
    images: product.images.map((image) => ({
      imageId: image.id,
      url: image.url,
      altText: image.altText,
      sortOrder: image.sortOrder,
      variantId: image.variantId ?? ALL,
    })),
  };
}

/**
 * Picks the values that differ from what is saved.
 *
 * @param before - What is saved.
 * @param after - What the form holds.
 * @returns Only the changed values.
 */
function changes<T extends Record<string, unknown>>(before: T, after: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(after).filter(([name, value]) => before[name] !== value),
  ) as Partial<T>;
}

/**
 * Checks whether an address can be shown as an image preview.
 *
 * @param url - The address as typed.
 * @returns True for a complete https address.
 */
function isShowable(url: string): boolean {
  return CreateImageRequestSchema.shape.url.safeParse(url).success;
}

/**
 * One image with its fields.
 *
 * @param props - The form, the image's place in it, the variant choices and how to remove it.
 * @returns The row.
 */
function ImageRow({
  register,
  control,
  index,
  invalid,
  variants,
  onRemove,
}: {
  register: UseFormRegister<Values>;
  control: Control<Values>;
  index: number;
  invalid: boolean;
  variants: { value: string; label: string }[];
  onRemove: () => void;
}) {
  const url = useWatch({ control, name: `images.${index}.url` });
  const number = index + 1;
  return (
    <li className="flex flex-wrap items-start gap-3 border-b py-4 md:flex-nowrap">
      <ProductImage
        image={isShowable(url) ? { url, altText: '' } : null}
        sizes="72px"
        className="size-18 shrink-0 text-[0px] [&_svg]:size-5"
      />
      <div className="grid min-w-0 flex-1 grid-cols-2 items-start gap-3 xl:grid-cols-[2fr_1.5fr_5rem_10rem]">
        <Field
          label="Image URL"
          aria-label={`URL of image ${number}`}
          wrapperClassName="col-span-2 xl:col-span-1"
          className={SMALL_FIELD}
          error={invalid ? 'Use an https:// address.' : undefined}
          {...register(`images.${index}.url`)}
        />
        <Field
          label="Alt text"
          aria-label={`Alt text of image ${number}`}
          wrapperClassName="col-span-2 xl:col-span-1"
          className={SMALL_FIELD}
          maxLength={300}
          {...register(`images.${index}.altText`)}
        />
        <Field
          label="Order"
          aria-label={`Order of image ${number}`}
          type="number"
          min={0}
          max={10_000}
          className={SMALL_FIELD}
          {...register(`images.${index}.sortOrder`, { valueAsNumber: true })}
        />
        <div className="flex min-w-0 flex-col gap-1.5">
          <span aria-hidden className="font-semibold">
            Variant
          </span>
          <Controller
            control={control}
            name={`images.${index}.variantId`}
            render={({ field }) => (
              <Select
                label={`Variant of image ${number}`}
                className={SMALL_FIELD}
                value={field.value}
                onChange={field.onChange}
                options={variants}
              />
            )}
          />
        </div>
      </div>
      <button
        type="button"
        aria-label={`Remove image ${number}`}
        onClick={onRemove}
        className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-secondary md:mt-6 lg:size-9"
      >
        <Trash2 className="size-4" aria-hidden />
      </button>
    </li>
  );
}

/**
 * The editor for a loaded product. Details and images are saved together; variants and the
 * status save on their own, and don't disturb what is being typed here.
 *
 * @param props - The product as it is saved now.
 * @returns The cards.
 */
function Editor({ product }: { product: AdminProduct }) {
  const queryClient = useQueryClient();
  const form = useForm({ resolver: zodResolver(EditorSchema), defaultValues: valuesOf(product) });
  const { register, control, handleSubmit, setValue, setError, reset, formState } = form;
  const { errors, isSubmitting, isDirty, isSubmitted } = formState;
  const images = useFieldArray({ control, name: 'images' });
  const problems =
    Object.keys(errors).filter((name) => name !== 'images').length +
    (Array.isArray(errors.images) ? errors.images.filter(Boolean).length : 0);

  /**
   * Saves one image, if it is new or changed.
   *
   * @param image - The image as the form holds it.
   * @param index - Its place in the form.
   * @param saved - The images as they are saved.
   * @returns Resolves once it is saved.
   */
  async function saveImage(image: ImageValues, index: number, saved: ImageValues[]): Promise<void> {
    const { imageId, variantId, ...rest } = image;
    const before = saved.find((other) => other.imageId === imageId);
    if (!before) {
      const created = await api<AdminImage>('POST', `/admin/products/${product.id}/images`, {
        ...rest,
        variantId: variantId === ALL ? null : variantId,
      });
      // If a later step fails, saving again must not add it twice.
      setValue(`images.${index}.imageId`, created.id);
      return;
    }
    const { variantId: movedTo, ...changed } = changes(before, image);
    const body = {
      ...changed,
      ...(movedTo ? { variantId: movedTo === ALL ? null : movedTo } : {}),
    };
    if (Object.keys(body).length > 0) await api('PATCH', `/admin/images/${imageId}`, body);
  }

  /**
   * Saves what changed: the details, then the images.
   *
   * @param values - The checked values.
   * @returns Resolves once everything is saved, or once the problem is shown.
   */
  async function save({ images: wanted, ...details }: Values): Promise<void> {
    const { images: saved, ...before } = valuesOf(product);
    try {
      const changed: Partial<Details> = changes<Details>(before, details);
      if (Object.keys(changed).length > 0) {
        await api('PATCH', `/admin/products/${product.id}`, changed);
      }
      for (const image of saved) {
        if (!wanted.some(({ imageId }) => imageId === image.imageId)) {
          await api('DELETE', `/admin/images/${image.imageId}`);
        }
      }
      for (const [index, image] of wanted.entries()) await saveImage(image, index, saved);
      const current = await api<AdminProduct>('GET', `/admin/products/${product.id}`);
      reset(valuesOf(current));
      toast.success('Changes saved');
    } catch (error) {
      if (error instanceof ApiError && error.code === 'CONFLICT' && /slug/i.test(error.message)) {
        setError('slug', { type: 'taken' }, { shouldFocus: true });
      } else {
        toastError('Couldn’t save everything', error);
      }
    } finally {
      // Some steps may have worked; the next attempt compares with what is saved now.
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
    }
  }

  const variantOptions = [
    { value: ALL, label: 'All variants' },
    ...product.variants.map(({ id, name }) => ({ value: id, label: name })),
  ];
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_300px] lg:gap-6">
      <form
        id="product"
        noValidate
        onSubmit={(event) => void handleSubmit(save)(event)}
        className="contents min-w-0 flex-col gap-4 lg:flex lg:gap-6"
      >
        <Card title="Details">
          <DetailsFields
            register={register as unknown as UseFormRegister<Details>}
            control={control as unknown as Control<Details>}
            errors={errors}
          />
        </Card>
        <VariantsCard product={product} />
        <Card
          title={
            <>
              Images{' '}
              <span className="num font-normal text-muted-foreground">
                · {images.fields.length} of up to {MAX_IMAGES}
              </span>
            </>
          }
        >
          {images.fields.length > 0 && (
            <ul className="border-t">
              {images.fields.map((field, index) => (
                <ImageRow
                  key={field.id}
                  register={register}
                  control={control}
                  index={index}
                  invalid={Boolean(errors.images?.[index]?.url)}
                  variants={variantOptions}
                  onRemove={() => images.remove(index)}
                />
              ))}
            </ul>
          )}
          <div>
            <Button
              variant="secondary"
              size="sm"
              disabled={images.fields.length >= MAX_IMAGES}
              onClick={() =>
                images.append({
                  imageId: '',
                  url: '',
                  altText: product.name,
                  sortOrder: Math.max(-1, ...form.getValues('images').map((i) => i.sortOrder)) + 1,
                  variantId: ALL,
                })
              }
            >
              <Plus className="size-4" aria-hidden />
              Add image by URL
            </Button>
          </div>
        </Card>
      </form>
      <div className="flex flex-col gap-4 lg:sticky lg:top-6">
        <StatusCard product={product} />
        <Card title="Changes">
          <p role="status" className="text-muted-foreground">
            {isSubmitted && problems > 0
              ? `${count(problems, 'field')} ${problems === 1 ? 'needs' : 'need'} fixing before you can save.`
              : isDirty
                ? 'Details or images have unsaved changes.'
                : 'Details and images are saved.'}
          </p>
          <Button
            type="submit"
            form="product"
            size="sm"
            disabled={!isDirty}
            loading={isSubmitting && 'Saving…'}
          >
            Save changes
          </Button>
        </Card>
      </div>
    </div>
  );
}

/**
 * The page that edits a product.
 *
 * @param props - The product's id.
 * @returns The page.
 */
export function ProductEditor({ productId }: { productId: string }) {
  const { data: product, error, refetch } = useAdminProduct(productId);
  const trail = [{ href: '/admin/products', label: 'Products' }, { label: 'Edit' }];
  if (!product) {
    return (
      <AdminPage title="Product" trail={trail}>
        <LoadState what="The product" error={error} onRetry={refetch} />
      </AdminPage>
    );
  }
  return (
    <AdminPage
      trail={trail}
      title={
        <>
          {product.name}
          <StatusBadge product={product.status} />
        </>
      }
      action={
        // Drafts and archived products have no page in the shop.
        product.status === 'ACTIVE' && (
          <Button asChild size="sm" variant="outline">
            <Link href={`/products/${product.slug}`}>View in shop</Link>
          </Button>
        )
      }
    >
      <Editor product={product} />
    </AdminPage>
  );
}
