import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

export type DatabaseConnectionOptions = {
  connectionString: string;
  /** Maximum connections in the pg pool. */
  maxConnections?: number;
};

/** Creates the node-postgres driver adapter that Prisma 7 requires. */
export function createPrismaAdapter({
  connectionString,
  maxConnections = 10,
}: DatabaseConnectionOptions): PrismaPg {
  return new PrismaPg({ connectionString, max: maxConnections });
}

/**
 * Creates a standalone Prisma client (scripts, seeds, tests).
 * The API wraps PrismaClient in its own Nest provider instead.
 */
export function createPrismaClient(options: DatabaseConnectionOptions): PrismaClient {
  return new PrismaClient({ adapter: createPrismaAdapter(options) });
}
