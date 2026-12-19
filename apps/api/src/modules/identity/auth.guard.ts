import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@cartizen/contracts';
import type { FastifyRequest } from 'fastify';
import { AppException } from '../../common/errors/app.exception.js';
import { AppConfig } from '../../config/app-config.js';
import { IS_PUBLIC_KEY, OPTIONAL_AUTH_KEY, ROLES_KEY } from './auth.decorators.js';
import { sessionCookieName } from './session-cookie.js';
import { SessionService } from './session.service.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
export const CSRF_HEADER = 'x-csrf-token';

/**
 * Global guard. Every route requires a valid session unless marked @Public().
 * Authenticated state-changing requests must carry the session's CSRF token,
 * and @Roles() restricts routes by role.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly config: AppConfig,
  ) {}

  /**
   * Authenticates every request that isn't public. Throws UNAUTHORIZED without a
   * live session, FORBIDDEN when a state-changing request lacks the session's CSRF
   * token or the caller's role isn't allowed. On success the caller is attached to
   * the request as `request.auth`. Routes marked @OptionalAuth() also let anonymous
   * callers through, without `request.auth`.
   *
   * @param context - Nest's handle on the current request.
   * @returns True when the request may proceed.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      // Public routes never act on the session, so they need no CSRF token.
      return true;
    }

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const token = request.cookies[sessionCookieName(this.config)];
    const auth = token ? await this.sessions.resolve(token) : null;
    if (!auth) {
      if (this.reflector.getAllAndOverride<boolean>(OPTIONAL_AUTH_KEY, targets)) return true;
      throw AppException.unauthorized();
    }
    if (
      !SAFE_METHODS.has(request.method) &&
      !this.sessions.verifyCsrfToken(auth, request.headers[CSRF_HEADER])
    ) {
      throw AppException.forbidden('Missing or invalid CSRF token');
    }

    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, targets);
    if (roles && !roles.includes(auth.role)) {
      throw AppException.forbidden();
    }

    request.auth = auth;
    return true;
  }
}
