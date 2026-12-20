'use client';

import {
  type AdminVariant,
  CreateVariantRequestSchema,
  MAX_PRICE_MINOR,
} from '@cartizen/contracts';
import { Plus, Trash2 } from 'lucide-react';
import {
  type Control,
  type FieldErrors,
  useFieldArray,
  type UseFormRegister,
} from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, FieldError } from '@/components/ui/field';
import { fromMinor, toMinor } from '@/lib/money';
import { SMALL_FIELD } from './parts';

const variant = CreateVariantRequestSchema.shape;

/** What the variant form holds: text as typed, checked against the API's limits. */
export const variantShape = {
  sku: variant.sku,
  name: variant.name,
  attributes: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(40),
        value: z.string().trim().min(1).max(100),
      }),
    )
    .refine((rows) => new Set(rows.map(({ key }) => key)).size === rows.length),
  price: z.string().refine((text) => {
    const minor = toMinor(text);
    return minor !== null && minor <= MAX_PRICE_MINOR;
  }),
  stock: z.string().regex(/^\d{1,6}$/),
};
export type VariantValues = {
  sku: string;
  name: string;
  attributes: { key: string; value: string }[];
  price: string;
  stock: string;
};

/**
 * Fills the form from a variant.
 *
 * @param existing - The variant; leave out for a new one.
 * @param like - Another variant of the product, whose attribute names and price to suggest.
 * @returns The form's values.
 */
export function variantValues(existing?: AdminVariant, like?: AdminVariant): VariantValues {
  const attributes = existing
    ? Object.entries(existing.attributes).map(([key, value]) => ({ key, value }))
    : Object.keys(like?.attributes ?? {}).map((key) => ({ key, value: '' }));
  const shown = existing ?? like;
  return {
    sku: existing?.sku ?? '',
    name: existing?.name ?? '',
    attributes,
    price: shown ? fromMinor(shown.price.amount) : '',
    stock: '0',
  };
}

/**
 * Turns the form into what the API takes.
 *
 * @param values - The checked values.
 * @returns The variant's fields, without its starting stock.
 */
export function variantBody({ sku, name, attributes, price }: VariantValues) {
  return {
    sku,
    name,
    attributes: Object.fromEntries(attributes.map(({ key, value }) => [key, value])),
    priceMinor: toMinor(price) ?? 0,
  };
}

type VariantFieldsProps = {
  register: UseFormRegister<VariantValues>;
  control: Control<VariantValues>;
  errors: FieldErrors<VariantValues>;
  /** Asks for the starting stock; only for new variants. */
  withStock: boolean;
};

/**
 * SKU, name, price, attributes and, for a new variant, its starting stock.
 *
 * @param props - The form they belong to.
 * @returns The fields.
 */
export function VariantFields({ register, control, errors, withStock }: VariantFieldsProps) {
  const { fields, append, remove } = useFieldArray({ control, name: 'attributes' });
  return (
    <>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Field
          label="SKU"
          className={SMALL_FIELD}
          error={
            errors.sku &&
            (errors.sku.type === 'taken'
              ? 'Another variant uses this SKU.'
              : 'Use 2 to 64 letters, digits or dashes.')
          }
          {...register('sku')}
        />
        <Field
          label="Variant name"
          placeholder="Chalk · UK 9"
          className={SMALL_FIELD}
          error={errors.name && 'Enter a name, up to 100 characters.'}
          {...register('name')}
        />
        <Field
          label="Price"
          prefix="₹"
          inputMode="decimal"
          className={SMALL_FIELD}
          error={errors.price && 'Enter an amount such as 7499.00.'}
          {...register('price')}
        />
        {withStock && (
          <Field
            label="Starting stock"
            inputMode="numeric"
            className={SMALL_FIELD}
            error={errors.stock && 'Enter a whole number.'}
            {...register('stock')}
          />
        )}
      </div>
      <fieldset className="flex flex-col items-start gap-2">
        <legend className="pb-1.5 font-semibold">Attributes</legend>
        {fields.map((field, index) => (
          <div key={field.id} className="flex w-full items-center gap-2">
            <Field
              label={`Attribute ${index + 1}`}
              hideLabel
              placeholder="Name, e.g. color"
              className={SMALL_FIELD}
              wrapperClassName="flex-1"
              aria-invalid={Boolean(errors.attributes?.[index]?.key)}
              {...register(`attributes.${index}.key`)}
            />
            <Field
              label={`Value ${index + 1}`}
              hideLabel
              placeholder="Value"
              className={SMALL_FIELD}
              wrapperClassName="flex-1"
              aria-invalid={Boolean(errors.attributes?.[index]?.value)}
              {...register(`attributes.${index}.value`)}
            />
            <button
              type="button"
              aria-label={`Remove attribute ${index + 1}`}
              onClick={() => remove(index)}
              className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-secondary lg:size-9"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          </div>
        ))}
        {errors.attributes && (
          <FieldError>Give every attribute a different name, and a value.</FieldError>
        )}
        <Button variant="secondary" size="sm" onClick={() => append({ key: '', value: '' })}>
          <Plus className="size-4" aria-hidden />
          Add attribute
        </Button>
      </fieldset>
    </>
  );
}
