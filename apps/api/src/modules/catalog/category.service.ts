import { Injectable } from '@nestjs/common';
import type { CategoryNode, CategoryRef } from '@cartizen/contracts';
import { AppException } from '../../common/errors/app.exception.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { CATALOG_CACHE, PUBLIC_PRODUCT_WHERE } from './catalog.constants.js';
import { buildCategoryTree, CategoryIndex } from './category-tree.js';

export type ResolvedCategory = { category: CategoryNode; descendantIds: string[] };

@Injectable()
export class CategoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  /** The full category tree with listable-product counts (cached). */
  async getTree(): Promise<CategoryNode[]> {
    return this.cache.getOrSet(
      CATALOG_CACHE.categoryTreeKey,
      CATALOG_CACHE.categoryTreeTtlSeconds,
      () => this.loadTree(),
    );
  }

  /** Resolves an id or slug, with all descendant ids for filtering. Throws NOT_FOUND. */
  async resolve(idOrSlug: string): Promise<ResolvedCategory> {
    const index = new CategoryIndex(await this.getTree());
    const category = index.find(idOrSlug);
    if (!category) {
      throw AppException.notFound('Category not found');
    }
    return { category, descendantIds: index.descendantIds(category) };
  }

  async breadcrumbs(categoryId: string): Promise<CategoryRef[]> {
    return new CategoryIndex(await this.getTree()).breadcrumbs(categoryId);
  }

  /** Call after any category or product-visibility change. */
  async invalidate(): Promise<void> {
    await this.cache.delete(CATALOG_CACHE.categoryTreeKey);
  }

  private async loadTree(): Promise<CategoryNode[]> {
    const [rows, counts] = await Promise.all([
      this.prisma.category.findMany({
        select: {
          id: true,
          parentId: true,
          name: true,
          slug: true,
          description: true,
          sortOrder: true,
        },
      }),
      this.prisma.product.groupBy({
        by: ['categoryId'],
        where: PUBLIC_PRODUCT_WHERE,
        _count: { _all: true },
      }),
    ]);
    return buildCategoryTree(
      rows,
      new Map(counts.map((count) => [count.categoryId, count._count._all])),
    );
  }
}
