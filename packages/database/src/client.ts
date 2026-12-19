import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

export type CreatePrismaClientOptions = {
  connectionString: string;
  /** Maximum connections in the pg pool. */
  maxConnections?: number;
};

/**
 * Creates a Prisma client backed by the node-postgres driver adapter.
 * Apps own the client's lifecycle (connect on boot, disconnect on shutdown).
 */
export function createPrismaClient({
  connectionString,
  maxConnections = 10,
}: CreatePrismaClientOptions): PrismaClient {
  const adapter = new PrismaPg({ connectionString, max: maxConnections });
  return new PrismaClient({ adapter });
}
