import { createPrismaClient, type PrismaClient } from '@cartizen/database';

/** A standalone Prisma client for arranging test data. */
export function createTestPrisma(): PrismaClient {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set; integration tests must run via globalSetup');
  }
  return createPrismaClient({ connectionString, maxConnections: 2 });
}

/** Empties every application table (keeps migration history). */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map(({ tablename }) => `"public"."${tablename}"`).join(', ');
  // Table names come from pg_tables, not user input.
  await prisma.$executeRawUnsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
}
