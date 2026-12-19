import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

/**
 * Owns stock levels. Reads are never cached: availability must be current.
 * Stock changes (admin adjustments, checkout) arrive in later phases.
 */
@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  /** Current available quantity per variant. Variants without a row are absent (zero stock). */
  async getQuantities(variantIds: readonly string[]): Promise<Map<string, number>> {
    if (variantIds.length === 0) return new Map();
    const rows = await this.prisma.inventory.findMany({
      where: { variantId: { in: [...variantIds] } },
      select: { variantId: true, availableQuantity: true },
    });
    return new Map(rows.map((row) => [row.variantId, row.availableQuantity]));
  }
}
