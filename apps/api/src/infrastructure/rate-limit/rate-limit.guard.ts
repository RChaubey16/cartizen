import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppException } from '../../common/errors/app.exception.js';
import { RATE_LIMIT_KEY, type RateLimitRule } from './rate-limit.decorator.js';
import { RateLimitService } from './rate-limit.service.js';

/** Enforces @RateLimit rules. Runs before authentication and body validation. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly limiter: RateLimitService,
  ) {}

  /**
   * Counts the request against each @RateLimit rule on the route. Throws
   * RATE_LIMITED, with a Retry-After header, when any rule is over its limit.
   *
   * @param context - Nest's handle on the current request.
   * @returns True when the request is within every limit.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const rules = this.reflector.getAllAndOverride<RateLimitRule[] | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!rules?.length) return true;

    const http = context.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    for (const rule of rules) {
      const identifier = identify(rule, request);
      if (!identifier) continue;
      const result = await this.limiter.consume(
        rule.name,
        identifier,
        rule.limit,
        rule.windowSeconds,
      );
      if (!result.allowed) {
        void http
          .getResponse<FastifyReply>()
          .header('retry-after', String(result.retryAfterSeconds));
        throw AppException.rateLimited();
      }
    }
    return true;
  }
}

/**
 * Picks the value a rule limits on: the client IP, or the normalized email in the
 * request body. The body is not validated yet (guards run before pipes), so it is
 * read defensively.
 *
 * @param rule - The rate-limit rule.
 * @param request - The incoming request.
 * @returns The identifier, or undefined to skip the rule for this request.
 */
function identify(rule: RateLimitRule, request: FastifyRequest): string | undefined {
  if (rule.by === 'ip') return request.ip;
  // The body is not validated yet (guards run before pipes), so read it defensively.
  const email = (request.body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : undefined;
}
