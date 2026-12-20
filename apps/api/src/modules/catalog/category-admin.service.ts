import { Injectable } from '@nestjs/common';
import type {
  AdminCategory,
  CreateCategoryRequest,
  UpdateCategoryRequest,
} from '@cartizen/contracts';
import type { Prisma } from '@cartizen/database';
import { AppException } from '../../common/errors/app.exception.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { Actor } from '../audit/actor.js';
import { AuditService } from '../audit/audit.service.js';
import { rethrowUniqueViolation, toAdminCategory } from './admin-mappers.js';
import { CategoryService } from './category.service.js';
import { slugify, withSuffix } from './slug.js';

/** Admin writes to the category tree. Every write is audited and clears the cached tree. */
@Injectable()
export class CategoryAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly categories: CategoryService,
  ) {}

  /**
   * Lists every category as a flat list, including empty ones.
   *
   * @returns All categories, ordered by sort order then name.
   */
  async list(): Promise<AdminCategory[]> {
    const rows = await this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toAdminCategory);
  }

  /**
   * Creates a category. Throws NOT_FOUND for an unknown parent and CONFLICT for a taken slug.
   *
   * @param input - The validated category.
   * @param actor - The admin making the change.
   * @returns The new category.
   */
  async create(input: CreateCategoryRequest, actor: Actor): Promise<AdminCategory> {
    const row = await this.prisma
      .$transaction(async (tx) => {
        if (input.parentId) await this.requireCategory(tx, input.parentId, 'Parent category');
        const slug = await this.resolveSlug(tx, input.slug, input.name);
        const category = await tx.category.create({
          data: {
            name: input.name,
            slug,
            parentId: input.parentId ?? null,
            description: input.description ?? null,
            sortOrder: input.sortOrder ?? 0,
          },
        });
        await this.audit.record(tx, actor, {
          action: 'category.create',
          entityType: 'category',
          entityId: category.id,
          entityLabel: category.name,
          metadata: { name: category.name, slug: category.slug, parentId: category.parentId },
        });
        return category;
      })
      .catch((error: unknown) => rethrowUniqueViolation(error, 'Slug is already in use'));
    await this.categories.invalidate();
    return toAdminCategory(row);
  }

  /**
   * Updates a category. Moving it under itself or one of its descendants is
   * rejected with CONFLICT, as is a taken slug. Throws NOT_FOUND for unknown ids.
   *
   * @param categoryId - The category to change.
   * @param input - The validated fields to change.
   * @param actor - The admin making the change.
   * @returns The updated category.
   */
  async update(
    categoryId: string,
    input: UpdateCategoryRequest,
    actor: Actor,
  ): Promise<AdminCategory> {
    const row = await this.prisma
      .$transaction(async (tx) => {
        const existing = await this.requireCategory(tx, categoryId, 'Category');
        if (input.parentId) {
          await this.requireCategory(tx, input.parentId, 'Parent category');
          await this.assertNotDescendant(tx, categoryId, input.parentId);
        }
        if (input.slug && input.slug !== existing.slug) {
          await this.assertSlugFree(tx, input.slug);
        }
        const category = await tx.category.update({ where: { id: categoryId }, data: input });
        await this.audit.record(tx, actor, {
          action: 'category.update',
          entityType: 'category',
          entityId: categoryId,
          entityLabel: category.name,
          metadata: { fields: Object.keys(input) },
        });
        return category;
      })
      .catch((error: unknown) => rethrowUniqueViolation(error, 'Slug is already in use'));
    await this.categories.invalidate();
    return toAdminCategory(row);
  }

  /**
   * Deletes an empty category. Throws CONFLICT when it still has subcategories
   * or products (move or archive them first) and NOT_FOUND for unknown ids.
   *
   * @param categoryId - The category to delete.
   * @param actor - The admin making the change.
   * @returns Resolves once the category is deleted.
   */
  async delete(categoryId: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const category = await this.requireCategory(tx, categoryId, 'Category');
      const [children, products] = await Promise.all([
        tx.category.count({ where: { parentId: categoryId } }),
        tx.product.count({ where: { categoryId } }),
      ]);
      if (children > 0 || products > 0) {
        throw AppException.conflict(
          'Only empty categories can be deleted: move its subcategories and products first',
        );
      }
      await tx.category.delete({ where: { id: categoryId } });
      await this.audit.record(tx, actor, {
        action: 'category.delete',
        entityType: 'category',
        entityId: categoryId,
        entityLabel: category.name,
        metadata: { name: category.name, slug: category.slug },
      });
    });
    await this.categories.invalidate();
  }

  /**
   * Loads a category or throws NOT_FOUND.
   *
   * @param tx - The open transaction.
   * @param categoryId - The category id.
   * @param label - How to name it in the error message.
   * @returns The category row.
   */
  private async requireCategory(
    tx: Prisma.TransactionClient,
    categoryId: string,
    label: string,
  ): Promise<{ id: string; slug: string; name: string }> {
    const category = await tx.category.findUnique({
      where: { id: categoryId },
      select: { id: true, slug: true, name: true },
    });
    if (!category) throw AppException.notFound(`${label} not found`);
    return category;
  }

  /**
   * Rejects a parent that is the category itself or one of its descendants,
   * which would create a cycle. Throws CONFLICT.
   *
   * @param tx - The open transaction.
   * @param categoryId - The category being moved.
   * @param newParentId - The proposed parent.
   * @returns Resolves when the move is safe.
   */
  private async assertNotDescendant(
    tx: Prisma.TransactionClient,
    categoryId: string,
    newParentId: string,
  ): Promise<void> {
    const rows = await tx.category.findMany({ select: { id: true, parentId: true } });
    const parentOf = new Map(rows.map((row) => [row.id, row.parentId]));
    for (let id: string | null | undefined = newParentId; id; id = parentOf.get(id)) {
      if (id === categoryId) {
        throw AppException.conflict('A category cannot be moved under itself or its descendants');
      }
    }
  }

  /**
   * Uses the requested slug (CONFLICT if taken) or derives a free one from the name.
   *
   * @param tx - The open transaction.
   * @param requested - The slug the admin asked for, if any.
   * @param name - The name to derive a slug from.
   * @returns A slug that is free right now.
   */
  private async resolveSlug(
    tx: Prisma.TransactionClient,
    requested: string | undefined,
    name: string,
  ): Promise<string> {
    if (requested) {
      await this.assertSlugFree(tx, requested);
      return requested;
    }
    const base = slugify(name);
    return (await tx.category.count({ where: { slug: base } })) === 0 ? base : withSuffix(base);
  }

  /**
   * Throws CONFLICT when another category already uses the slug.
   *
   * @param tx - The open transaction.
   * @param slug - The slug to check.
   * @returns Resolves when the slug is free.
   */
  private async assertSlugFree(tx: Prisma.TransactionClient, slug: string): Promise<void> {
    if ((await tx.category.count({ where: { slug } })) > 0) {
      throw AppException.conflict('Slug is already in use', [{ path: 'slug', message: 'taken' }]);
    }
  }
}
