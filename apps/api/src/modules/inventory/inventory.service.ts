import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

/**
 * Owns stock levels. Reads are never cached: availability must be current.
 * Stock changes (admin adjustments, checkout) arrive in later phases.
 */
@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Fetches current available quantities, never from cache. Variants without
   * an inventory row are left out, which means zero stock.
   *
   * @param variantIds - The variant ids to look up.
   * @returns A map from variant id to available quantity.
   */
  async getQuantities(variantIds: readonly string[]): Promise<Map<string, number>> {
    if (variantIds.length === 0) return new Map();
    const rows = await this.prisma.inventory.findMany({
      where: { variantId: { in: [...variantIds] } },
      select: { variantId: true, availableQuantity: true },
    });
    return new Map(rows.map((row) => [row.variantId, row.availableQuantity]));
  }
}
