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

  /**
   * Fetches the category tree with counts of listable products, served from
   * cache when possible.
   *
   * @returns The root categories with their nested children.
   */
  async getTree(): Promise<CategoryNode[]> {
    return this.cache.getOrSet(
      CATALOG_CACHE.categoryTreeKey,
      CATALOG_CACHE.categoryTreeTtlSeconds,
      () => this.loadTree(),
    );
  }

  /**
   * Resolves a category by id or slug, including the ids of all its
   * descendants. Throws NOT_FOUND when no category matches.
   *
   * @param idOrSlug - The category id or slug.
   * @returns The category, plus its own id and the ids of all its descendants.
   */
  async resolve(idOrSlug: string): Promise<ResolvedCategory> {
    const index = new CategoryIndex(await this.getTree());
    const category = index.find(idOrSlug);
    if (!category) {
      throw AppException.notFound('Category not found');
    }
    return { category, descendantIds: index.descendantIds(category) };
  }

  /**
   * Builds the category path from the root down to a category.
   *
   * @param categoryId - The category id.
   * @returns The path from the root, or an empty list if the category is unknown.
   */
  async breadcrumbs(categoryId: string): Promise<CategoryRef[]> {
    return new CategoryIndex(await this.getTree()).breadcrumbs(categoryId);
  }

  /**
   * Clears the cached category tree. Call after any category change or any
   * change to product visibility.
   *
   * @returns Resolves once the cache entry is deleted.
   */
  async invalidate(): Promise<void> {
    await this.cache.delete(CATALOG_CACHE.categoryTreeKey);
  }

  /**
   * Loads categories and listable-product counts from the database and builds
   * the tree.
   *
   * @returns The root categories with their nested children.
   */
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
