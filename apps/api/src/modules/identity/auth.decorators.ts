import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { UserRole } from '@cartizen/contracts';
import type { FastifyRequest } from 'fastify';
import type { AuthContext } from './auth-context.js';

export const IS_PUBLIC_KEY = 'cartizen:is-public';
export const ROLES_KEY = 'cartizen:roles';
export const OPTIONAL_AUTH_KEY = 'cartizen:optional-auth';

/**
 * Opts a route (or controller) out of authentication. Every other route
 * requires a session: the API is closed by default.
 *
 * @returns A route or controller decorator read by AuthGuard.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Lets a route serve signed-in and anonymous callers alike (e.g. the cart). A
 * valid session is attached as `request.auth`, with the usual CSRF check on
 * writes; a missing or expired one just means an anonymous caller.
 *
 * @returns A route or controller decorator read by AuthGuard.
 */
export const OptionalAuth = () => SetMetadata(OPTIONAL_AUTH_KEY, true);

/**
 * Restricts a route (or controller) to the given roles. AuthGuard answers
 * FORBIDDEN to signed-in users with any other role.
 *
 * @param roles - The roles allowed in, e.g. 'ADMIN'.
 * @returns A route or controller decorator read by AuthGuard.
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

/** Injects the authenticated caller. Only use on routes that require auth. */
export const CurrentAuth = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthContext => {
    const auth = context.switchToHttp().getRequest<FastifyRequest>().auth;
    if (!auth) {
      throw new Error('CurrentAuth used on a route without authentication');
    }
    return auth;
  },
);
