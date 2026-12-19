import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppException } from '../errors/app.exception.js';
import { toErrorResponse } from '../errors/error-response.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Builds a hook that rejects state-changing browser requests from origins that
 * aren't allowed. Browsers always send `Origin` on cross-site POST/PATCH/DELETE, so
 * this blocks CSRF-style requests even on public routes such as login. Requests
 * without an Origin header (curl, server-to-server) are not browser CSRF and pass through.
 *
 * @param allowedOrigins - The configured CORS origins; the API's own origin is always allowed.
 * @returns A Fastify onRequest hook that replies 403 to disallowed origins.
 */
export function createOriginCheck(allowedOrigins: readonly string[]) {
  const allowed = new Set(allowedOrigins);
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (SAFE_METHODS.has(request.method)) return;
    const origin = request.headers.origin;
    if (!origin || allowed.has(origin) || origin === `${request.protocol}://${request.host}`) {
      return;
    }
    const { status, body } = toErrorResponse(
      AppException.forbidden('Cross-origin request not allowed'),
      request.id,
    );
    await reply.status(status).send(body);
  };
}
