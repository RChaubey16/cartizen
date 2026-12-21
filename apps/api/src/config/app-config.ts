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

/**
 * Makes a variable optional, treating an empty value (as in .env.example) as not set.
 *
 * @param schema - The rule for a non-empty value.
 * @returns A schema that yields undefined when the variable is missing or empty.
 */
const optional = (schema: z.ZodString | z.ZodURL) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const EnvFieldsSchema = z.object({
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
  /** Where the storefront runs; used for links given to agents. */
  WEB_APP_URL: z.url({ protocol: /^https?$/ }).default('http://localhost:3000'),
  /** Razorpay test-mode credentials. Online payment is off unless all three are set. */
  RAZORPAY_KEY_ID: optional(
    z.string().regex(/^rzp_test_/, 'must be a test-mode key (rzp_test_…); live keys are refused'),
  ),
  RAZORPAY_KEY_SECRET: optional(z.string()),
  RAZORPAY_WEBHOOK_SECRET: optional(z.string().min(16, 'must be at least 16 characters')),
  /**
   * Receives a short message when money needs a person's attention (Slack, Discord or any
   * endpoint taking JSON). Leave empty to rely on the error log alone.
   */
  ALERT_WEBHOOK_URL: optional(z.url({ protocol: /^https?$/ })),
});

export const EnvSchema = EnvFieldsSchema.superRefine((env, context) => {
  const names = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'] as const;
  const missing = names.filter((name) => !env[name]);
  if (missing.length === 0 || missing.length === names.length) return;
  for (const name of missing) {
    context.addIssue({
      code: 'custom',
      path: [name],
      message: 'set all RAZORPAY_* values or none',
    });
  }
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
