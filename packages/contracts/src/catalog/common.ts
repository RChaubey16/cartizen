import { z } from 'zod';

/** Lowercase kebab-case slug, e.g. "everyday-backpack". */
export const SlugSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be a lowercase kebab-case slug');

/**
 * A path reference that accepts either a UUID or a slug. UUIDs are valid slugs
 * syntactically, so one pattern covers both.
 */
export const IdOrSlugSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/i, 'must be an id or slug');

export const CategoryRefSchema = z
  .object({
    id: z.uuid(),
    slug: z.string(),
    name: z.string(),
  })
  .meta({ id: 'CategoryRef' });
export type CategoryRef = z.infer<typeof CategoryRefSchema>;

export const RatingSummarySchema = z
  .object({
    /** Average of approved reviews, rounded to one decimal; null when there are none. */
    average: z.number().min(1).max(5).nullable(),
    count: z.number().int().min(0),
  })
  .meta({ id: 'RatingSummary' });
export type RatingSummary = z.infer<typeof RatingSummarySchema>;
