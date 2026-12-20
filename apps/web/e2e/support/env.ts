import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The repository root. */
export const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

const rootEnv = `${ROOT}.env`;
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

export const WEB_URL = 'http://localhost:3100';
export const API_URL = 'http://localhost:4100';
export const WEBHOOK_SECRET = 'e2e-webhook-secret-not-real';
export const ADMIN = {
  email: 'admin@e2e.example',
  password: 'e2e-admin-password',
  name: 'Asha Admin',
};

/**
 * Points a database address at another database on the same server.
 *
 * @param name - The database to use.
 * @returns The address.
 */
export function databaseUrl(name: string): string {
  const url = new URL(
    process.env['E2E_POSTGRES_URL'] ??
      process.env['DATABASE_URL'] ??
      'postgresql://cartizen:cartizen@localhost:5432/cartizen',
  );
  url.pathname = `/${name}`;
  return url.toString();
}

const redis = new URL(process.env['REDIS_URL'] ?? 'redis://localhost:6379');
redis.pathname = '/15';
export const REDIS = redis;

/** Never the development database: the tests delete theirs before every run. */
export const E2E_DATABASE = 'cartizen_e2e';

/** What the API under test runs with. Every secret here is made up. */
export const API_ENV = {
  NODE_ENV: 'development' as const,
  PORT: '4100',
  LOG_LEVEL: 'warn',
  DATABASE_URL: databaseUrl(E2E_DATABASE),
  REDIS_URL: redis.toString(),
  CORS_ORIGINS: WEB_URL,
  WEB_APP_URL: WEB_URL,
  AUTH_SECRET: 'e2e-auth-secret-not-real-0123456789abcdef',
  RAZORPAY_KEY_ID: 'rzp_test_e2e',
  RAZORPAY_KEY_SECRET: 'e2e-key-secret-not-real',
  RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
};
