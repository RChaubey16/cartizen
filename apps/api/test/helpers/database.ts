import type { INestApplication } from '@nestjs/common';
import { createPrismaClient, type PrismaClient } from '@cartizen/database';
import { RedisService } from '../../src/infrastructure/redis/redis.service.js';

/**
 * Creates a standalone Prisma client for arranging and checking test data.
 *
 * @returns A client connected to the Testcontainers database.
 */
export function createTestPrisma(): PrismaClient {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set; integration tests must run via globalSetup');
  }
  return createPrismaClient({ connectionString, maxConnections: 2 });
}

/**
 * Empties every application table (keeps migration history).
 *
 * @param prisma - The test database client.
 * @returns Resolves once all tables are truncated.
 */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map(({ tablename }) => `"public"."${tablename}"`).join(', ');
  // Table names come from pg_tables, not user input.
  await prisma.$executeRawUnsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
}

/**
 * Empties the test Redis (cache, sessions and rate-limit counters) between tests.
 *
 * @param app - The test application, whose Redis connection is used.
 * @returns Resolves once Redis is flushed.
 */
export async function resetRedis(app: INestApplication): Promise<void> {
  await app.get(RedisService).client.flushdb();
}
