import type { Params } from 'nestjs-pino';
import type { AppConfig } from '../../config/app-config.js';
import { resolveRequestId } from '../http/request-id.js';

/** Never log credentials, tokens or session cookies. */
export const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'req.headers["x-api-key"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.passwordHash',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
];

/**
 * Builds the Pino HTTP logger settings: shared request ids, redaction of secrets,
 * log level by response status, no logs for health probes, and pretty output in
 * development only.
 *
 * @param config - The validated application configuration.
 * @returns The nestjs-pino module parameters.
 */
export function createLoggerParams(config: AppConfig): Params {
  const pretty = config.env.NODE_ENV === 'development';
  return {
    pinoHttp: {
      level: config.env.LOG_LEVEL,
      genReqId: (req) => resolveRequestId(req),
      redact: { paths: REDACTED_PATHS, censor: '[REDACTED]' },
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      // Health probes run every few seconds; logging them is noise.
      // Fastify's middleware layer rewrites req.url, so match on originalUrl.
      autoLogging: { ignore: (req) => isHealthProbe(req) },
      transport: pretty
        ? { target: 'pino-pretty', options: { singleLine: true, translateTime: 'SYS:HH:MM:ss' } }
        : undefined,
    },
  };
}

/**
 * Detects health-check requests so they are not logged on every probe. Checks
 * `originalUrl` because Fastify's middleware layer rewrites `url`.
 *
 * @param req - The incoming request.
 * @returns True for `/health/*` requests.
 */
function isHealthProbe(req: { url?: string; originalUrl?: string }): boolean {
  return (req.originalUrl ?? req.url ?? '').startsWith('/health/');
}
