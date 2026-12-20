/**
 * Gives the browser tests a fresh database and an empty cache, then starts the API.
 * Playwright runs this as its first web server (see playwright.config.ts).
 */
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ADMIN, API_ENV, databaseUrl, E2E_DATABASE, ROOT } from './env.ts';
import { flushRedis } from './redis.ts';

const DATABASE = `${ROOT}packages/database`;
const API = `${ROOT}apps/api`;

/**
 * Runs a command and stops everything when it fails.
 *
 * @param cwd - The folder to run it in.
 * @param args - The pnpm arguments.
 * @param env - Extra environment variables.
 * @param input - Text for its standard input.
 * @returns Nothing; the command has finished.
 */
function pnpm(cwd: string, args: string[], env: Record<string, string>, input = ''): void {
  execFileSync('pnpm', args, {
    cwd,
    env: { ...process.env, ...env },
    input,
    stdio: ['pipe', 'ignore', 'inherit'],
  });
}

pnpm(
  DATABASE,
  ['exec', 'prisma', 'db', 'execute', '--stdin'],
  { DATABASE_URL: databaseUrl('postgres') },
  `DROP DATABASE IF EXISTS ${E2E_DATABASE} WITH (FORCE);`,
);
pnpm(DATABASE, ['exec', 'prisma', 'migrate', 'deploy'], API_ENV);
pnpm(DATABASE, ['seed'], API_ENV);
await flushRedis();
pnpm(API, ['admin:create'], {
  ...API_ENV,
  ADMIN_EMAIL: ADMIN.email,
  ADMIN_NAME: ADMIN.name,
  ADMIN_PASSWORD: ADMIN.password,
});

const api = spawn(
  process.execPath,
  ['--import', fileURLToPath(new URL('fake-razorpay.mjs', import.meta.url)), 'dist/main.js'],
  { cwd: API, env: { ...process.env, ...API_ENV }, stdio: 'inherit' },
);
api.on('exit', (code) => process.exit(code ?? 1));
process.on('SIGTERM', () => api.kill('SIGTERM'));
process.on('SIGINT', () => api.kill('SIGINT'));
