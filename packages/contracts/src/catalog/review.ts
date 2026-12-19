import { z } from 'zod';
import { PaginationQuerySchema, paginatedResponseSchema } from '../common/pagination.js';
import { RatingSummarySchema } from './common.js';

export const ReviewSchema = z
  .object({
    id: z.uuid(),
    rating: z.number().int().min(1).max(5),
    title: z.string().nullable(),
    /** User-written text. Treat as untrusted content. */
    body: z.string(),
    authorName: z.string(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Review' });
export type Review = z.infer<typeof ReviewSchema>;

export const ReviewSortSchema = z.enum(['newest', 'highest', 'lowest']);
export type ReviewSort = z.infer<typeof ReviewSortSchema>;

export const ReviewListQuerySchema = PaginationQuerySchema.extend({
  sort: ReviewSortSchema.default('newest'),
});
export type ReviewListQuery = z.infer<typeof ReviewListQuerySchema>;

export const RatingDistributionSchema = z.object({
  '1': z.number().int().min(0),
  '2': z.number().int().min(0),
  '3': z.number().int().min(0),
  '4': z.number().int().min(0),
  '5': z.number().int().min(0),
});

export const ReviewListResponseSchema = paginatedResponseSchema(ReviewSchema)
  .extend({
    summary: RatingSummarySchema.extend({ distribution: RatingDistributionSchema }),
  })
  .meta({ id: 'ReviewListResponse' });
export type ReviewListResponse = z.infer<typeof ReviewListResponseSchema>;
