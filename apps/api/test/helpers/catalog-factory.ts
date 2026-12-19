import type { PrismaClient } from '@cartizen/database';

let sequence = 0;
const next = () => ++sequence;

export async function createCategory(
  prisma: PrismaClient,
  data: { name: string; slug?: string; parentId?: string; sortOrder?: number },
) {
  return prisma.category.create({
    data: {
      name: data.name,
      slug: data.slug ?? data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      parentId: data.parentId ?? null,
      sortOrder: data.sortOrder ?? 0,
    },
  });
}

export type VariantSpec = {
  name?: string;
  sku?: string;
  priceMinor?: number;
  attributes?: Record<string, string>;
  isActive?: boolean;
  /** Units in stock; null creates no inventory row. Defaults to 10. */
  stock?: number | null;
};

export type ReviewSpec = {
  rating: number;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt?: Date;
};

export async function createProduct(
  prisma: PrismaClient,
  spec: {
    categoryId: string;
    name: string;
    slug?: string;
    description?: string;
    status?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
    isFeatured?: boolean;
    createdAt?: Date;
    images?: number;
    variants?: VariantSpec[];
    reviews?: ReviewSpec[];
  },
) {
  const slug = spec.slug ?? spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const variants = spec.variants ?? [{}];
  return prisma.product.create({
    data: {
      name: spec.name,
      slug,
      description: spec.description ?? '',
      status: spec.status ?? 'ACTIVE',
      isFeatured: spec.isFeatured ?? false,
      createdAt: spec.createdAt ?? new Date(),
      category: { connect: { id: spec.categoryId } },
      images: {
        create: Array.from({ length: spec.images ?? 1 }, (_, index) => ({
          url: `https://images.example.com/${slug}-${index + 1}.jpg`,
          altText: `${spec.name} ${index + 1}`,
          sortOrder: index,
        })),
      },
      variants: {
        create: variants.map((variant, index) => {
          const n = next();
          return {
            name: variant.name ?? `Variant ${n}`,
            sku: variant.sku ?? `SKU-${n}`,
            priceMinor: variant.priceMinor ?? 100_00,
            attributes: variant.attributes ?? {},
            isActive: variant.isActive ?? true,
            sortOrder: index,
            ...(variant.stock === null
              ? {}
              : { inventory: { create: { availableQuantity: variant.stock ?? 10 } } }),
          };
        }),
      },
      reviews: {
        create: (spec.reviews ?? []).map((review) => ({
          authorName: `Reviewer ${next()}`,
          rating: review.rating,
          body: `Review body rated ${review.rating}`,
          status: review.status ?? 'APPROVED',
          createdAt: review.createdAt ?? new Date(),
        })),
      },
    },
    include: { variants: { orderBy: { sortOrder: 'asc' } } },
  });
}
