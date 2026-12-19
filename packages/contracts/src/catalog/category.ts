import { z } from 'zod';

const CategoryFieldsSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  /** Active products in this category and all of its descendants. */
  productCount: z.number().int().min(0),
});

export type CategoryNode = z.infer<typeof CategoryFieldsSchema> & { children: CategoryNode[] };

export const CategoryNodeSchema: z.ZodType<CategoryNode> = CategoryFieldsSchema.extend({
  get children() {
    return z.array(CategoryNodeSchema);
  },
}).meta({ id: 'CategoryNode' });

export const CategoryTreeResponseSchema = z
  .object({ items: z.array(CategoryNodeSchema) })
  .meta({ id: 'CategoryTreeResponse' });
export type CategoryTreeResponse = z.infer<typeof CategoryTreeResponseSchema>;
