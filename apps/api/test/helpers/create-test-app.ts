import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createApp } from '../../src/app.factory.js';
import { loadConfig } from '../../src/config/app-config.js';

export const TEST_ALLOWED_ORIGIN = 'http://localhost:3000';

/**
 * Boots the real application against the Testcontainers database and Redis, with
 * quiet logging and a fixed allowed origin.
 *
 * @param overrides - Environment variables to change for this app.
 * @returns The initialised application, ready for `app.inject()`.
 */
export async function createTestApp(
  overrides: Record<string, string> = {},
): Promise<NestFastifyApplication> {
  const config = loadConfig({
    ...process.env,
    NODE_ENV: 'test',
    LOG_LEVEL: process.env.TEST_LOG_LEVEL ?? 'silent',
    CORS_ORIGINS: TEST_ALLOWED_ORIGIN,
    AUTH_SECRET: 'integration-test-secret-at-least-32-characters',
    // Tests expire orders explicitly instead of waiting for the background sweep.
    ORDER_EXPIRY_SWEEP_SECONDS: '0',
    ...overrides,
  });
  const app = await createApp(config);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}
