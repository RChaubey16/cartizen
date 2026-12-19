import { z } from 'zod';

export const MAX_ADDRESSES_PER_USER = 20;

/**
 * Builds a required, trimmed text field for address schemas.
 *
 * @param max - The maximum length.
 * @returns A schema for non-empty trimmed text up to `max` characters.
 */
const text = (max: number) => z.string().trim().min(1).max(max);

const addressFields = {
  label: z.string().trim().max(40).nullable(),
  recipientName: text(100),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9 ()-]{6,19}$/, 'must be a valid phone number'),
  line1: text(200),
  line2: z.string().trim().max(200).nullable(),
  city: text(100),
  state: text(100),
  postalCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9 -]{3,12}$/, 'must be a valid postal code'),
  /** ISO 3166-1 alpha-2, e.g. "IN". */
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'must be a 2-letter country code'),
};

export const AddressSchema = z
  .object({
    id: z.uuid(),
    ...addressFields,
    isDefault: z.boolean(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'Address' });
export type Address = z.infer<typeof AddressSchema>;

export const CreateAddressRequestSchema = z
  .object({
    ...addressFields,
    label: addressFields.label.optional(),
    line2: addressFields.line2.optional(),
    country: addressFields.country.default('IN'),
    /** The first address is always the default. */
    isDefault: z.boolean().optional(),
  })
  .meta({ id: 'CreateAddressRequest' });
export type CreateAddressRequest = z.infer<typeof CreateAddressRequestSchema>;

export const UpdateAddressRequestSchema = z
  .object({ ...addressFields, isDefault: z.literal(true) })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'provide at least one field' })
  .meta({ id: 'UpdateAddressRequest' });
export type UpdateAddressRequest = z.infer<typeof UpdateAddressRequestSchema>;

export const AddressListResponseSchema = z
  .object({ items: z.array(AddressSchema) })
  .meta({ id: 'AddressListResponse' });
export type AddressListResponse = z.infer<typeof AddressListResponseSchema>;

export const AddressIdParamSchema = z.uuid();
