'use client';

import { CreateProductRequestSchema, SlugSchema } from '@cartizen/contracts';
import { Controller, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form';
import { z } from 'zod';
import { Choice } from '@/components/ui/choice';
import { Field, FieldError, TextArea } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { useAdminCategories } from '@/lib/api/admin';
import { categoryOptions } from '@/lib/category-options';
import { SMALL_FIELD } from './parts';

const product = CreateProductRequestSchema.shape;

/** The details that new and existing products share. */
export const detailsShape = {
  name: product.name,
  slug: z.union([SlugSchema, z.literal('')]),
  description: z.string().trim().max(10_000),
  categoryId: product.categoryId,
  isFeatured: z.boolean(),
};
export type Details = {
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  isFeatured: boolean;
};

type DetailsFieldsProps = {
  register: UseFormRegister<Details>;
  control: Control<Details>;
  errors: FieldErrors<Details>;
  /** Says what an empty slug means, for a new product. */
  slugHint?: string;
};

/**
 * Name, slug, description, category and whether the product is featured.
 *
 * @param props - The form they belong to.
 * @returns The fields.
 */
export function DetailsFields({ register, control, errors, slugHint }: DetailsFieldsProps) {
  const { data: categories = [] } = useAdminCategories();
  return (
    <>
      <Field
        label="Name"
        className={SMALL_FIELD}
        error={errors.name && 'Enter a name, up to 200 characters.'}
        {...register('name')}
      />
      <Field
        label="URL slug"
        className={SMALL_FIELD}
        hint={slugHint ?? 'Lowercase letters, numbers and hyphens. Changing it breaks old links.'}
        error={
          errors.slug &&
          (errors.slug.type === 'taken'
            ? 'Another product uses this slug.'
            : 'Use lowercase letters, numbers and hyphens.')
        }
        {...register('slug')}
      />
      <TextArea
        label="Description"
        hint="Plain text. Line breaks are kept."
        className="text-sm"
        error={errors.description && 'Use at most 10,000 characters.'}
        {...register('description')}
      />
      <div className="grid items-end gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="category" className="font-semibold">
            Category
          </label>
          <Controller
            control={control}
            name="categoryId"
            render={({ field }) => (
              <Select
                id="category"
                className={SMALL_FIELD}
                value={field.value}
                onChange={field.onChange}
                options={categoryOptions(categories)}
              />
            )}
          />
          {errors.categoryId && <FieldError>Choose a category.</FieldError>}
        </div>
        <Choice type="checkbox" {...register('isFeatured')}>
          Featured
        </Choice>
      </div>
    </>
  );
}
