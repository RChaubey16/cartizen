import { Injectable } from '@nestjs/common';
import type {
  RatingSummary,
  Review,
  ReviewListQuery,
  ReviewListResponse,
} from '@cartizen/contracts';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { toRatingSummary } from './rating.js';

const ORDER_BY = {
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
  highest: [{ rating: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
  lowest: [{ rating: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
} as const;

/** Product reviews. Only APPROVED reviews are ever exposed publicly. */
@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lists approved reviews for a product.
   *
   * @param productId - The product id.
   * @param query - Sort and pagination options.
   * @returns One page of reviews with the average rating and rating distribution.
   */
  async listApproved(productId: string, query: ReviewListQuery): Promise<ReviewListResponse> {
    const where = { productId, status: 'APPROVED' } as const;
    const [rows, total, distributionRows] = await Promise.all([
      this.prisma.review.findMany({
        where,
        orderBy: [...ORDER_BY[query.sort]],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: {
          id: true,
          rating: true,
          title: true,
          body: true,
          authorName: true,
          createdAt: true,
        },
      }),
      this.prisma.review.count({ where }),
      this.prisma.review.groupBy({ by: ['rating'], where, _count: { _all: true } }),
    ]);

    const distribution = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    let ratingSum = 0;
    for (const row of distributionRows) {
      const key = String(row.rating) as keyof typeof distribution;
      distribution[key] = row._count._all;
      ratingSum += row.rating * row._count._all;
    }

    return {
      items: rows.map((row): Review => ({ ...row, createdAt: row.createdAt.toISOString() })),
      page: query.page,
      pageSize: query.pageSize,
      total,
      summary: { ...toRatingSummary(total ? ratingSum / total : null, total), distribution },
    };
  }

  /**
   * Calculates rating summaries for many products in one query, from approved
   * reviews only.
   *
   * @param productIds - The product ids.
   * @returns A map from product id to rating summary; products without reviews have a null average.
   */
  async getSummaries(productIds: readonly string[]): Promise<Map<string, RatingSummary>> {
    const summaries = new Map<string, RatingSummary>(
      productIds.map((id) => [id, toRatingSummary(null, 0)]),
    );
    if (productIds.length === 0) return summaries;

    const rows = await this.prisma.review.groupBy({
      by: ['productId'],
      where: { productId: { in: [...productIds] }, status: 'APPROVED' },
      _avg: { rating: true },
      _count: { _all: true },
    });
    for (const row of rows) {
      summaries.set(row.productId, toRatingSummary(row._avg.rating, row._count._all));
    }
    return summaries;
  }
}
