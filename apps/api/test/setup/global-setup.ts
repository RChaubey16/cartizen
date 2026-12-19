import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer } from '@testcontainers/redis';
import type { StartedTestContainer } from 'testcontainers';

declare global {
  var __TEST_CONTAINERS__: StartedTestContainer[] | undefined;
}

// Jest loads globalSetup as CommonJS (no import.meta); tests run from apps/api.
const databasePackageDir = resolve(process.cwd(), '../../packages/database');

/**
 * Starts disposable Postgres and Redis containers once per test run and applies
 * migrations. Workers inherit the connection URLs through process.env.
 *
 * @returns Resolves once both containers are up and the schema is migrated.
 */
export default async function globalSetup(): Promise<void> {
  const [postgres, redis] = await Promise.all([
    new PostgreSqlContainer('postgres:16-alpine').start(),
    new RedisContainer('redis:7-alpine').start(),
  ]);
  globalThis.__TEST_CONTAINERS__ = [postgres, redis];

  process.env['DATABASE_URL'] = postgres.getConnectionUri();
  process.env['REDIS_URL'] = redis.getConnectionUrl();

  execFileSync(join(databasePackageDir, 'node_modules/.bin/prisma'), ['migrate', 'deploy'], {
    cwd: databasePackageDir,
    env: process.env,
    stdio: 'pipe',
  });
}
