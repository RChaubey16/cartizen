import { z } from 'zod';

const commaSeparated = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  );

export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  CORS_ORIGINS: commaSeparated,
  /** Signs CSRF tokens. At least 32 characters; generate with `openssl rand -base64 48`. */
  AUTH_SECRET: z.string().min(32, 'must be at least 32 characters'),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  /** Number of reverse proxies in front of the app (e.g. 1 behind Coolify). 0 trusts none. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  /** How long an unpaid order holds its stock before it expires. */
  ORDER_PAYMENT_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(30),
  /** How often to expire unpaid orders, in seconds. 0 turns the sweep off (tests). */
  ORDER_EXPIRY_SWEEP_SECONDS: z.coerce.number().int().min(0).max(3600).default(60),
});

export type Env = z.infer<typeof EnvSchema>;

/** Validated, typed application configuration. Inject `AppConfig` anywhere. */
export class AppConfig {
  constructor(readonly env: Env) {}

  /**
   * Tells whether the app runs in production, which turns on stricter behaviour
   * (secure cookies, CSP, no Swagger).
   *
   * @returns True when NODE_ENV is production.
   */
  get isProduction(): boolean {
    return this.env.NODE_ENV === 'production';
  }
}

/**
 * Parses and validates environment variables. Fails fast with a readable list of
 * problems. Values are never echoed, because they may be secrets.
 *
 * @param source - The variables to read; defaults to process.env.
 * @returns The validated configuration.
 */
export function loadConfig(source: Record<string, string | undefined> = process.env): AppConfig {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return new AppConfig(result.data);
}
