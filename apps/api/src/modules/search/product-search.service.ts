import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { buildProductSearchSql, type ProductSearchCriteria } from './product-search.sql.js';

export type ProductSearchResult = { ids: string[]; total: number };

/** Finds matching product ids in display order. Hydration is the catalogue's job. */
@Injectable()
export class ProductSearchService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Finds the ids of matching products in display order. Loading the product
   * data is the catalogue's job.
   *
   * @param criteria - Search text, filters, sort and pagination, with categories already expanded.
   * @returns The ids of one page of products and the total match count.
   */
  async search(criteria: ProductSearchCriteria): Promise<ProductSearchResult> {
    const sql = buildProductSearchSql(criteria);
    const [countRows, pageRows] = await Promise.all([
      this.prisma.$queryRaw<{ total: number }[]>(sql.count),
      this.prisma.$queryRaw<{ id: string }[]>(sql.page),
    ]);
    return { ids: pageRows.map((row) => row.id), total: countRows[0]?.total ?? 0 };
  }
}
