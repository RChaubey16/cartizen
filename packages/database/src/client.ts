import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

export type DatabaseConnectionOptions = {
  connectionString: string;
  /** Maximum connections in the pg pool. */
  maxConnections?: number;
};

/**
 * Creates the node-postgres driver adapter that Prisma 7 requires.
 *
 * @param options - The connection string and pool size (default 10 connections).
 * @returns The adapter to pass to PrismaClient.
 */
export function createPrismaAdapter(options: DatabaseConnectionOptions): PrismaPg {
  return new PrismaPg({
    connectionString: options.connectionString,
    max: options.maxConnections ?? 10,
  });
}

/**
 * Creates a standalone Prisma client (scripts, seeds, tests).
 * The API wraps PrismaClient in its own Nest provider instead.
 *
 * @param options - The connection string and pool size.
 * @returns A Prisma client; call `$disconnect()` when done.
 */
export function createPrismaClient(options: DatabaseConnectionOptions): PrismaClient {
  return new PrismaClient({ adapter: createPrismaAdapter(options) });
}
