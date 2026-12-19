import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { UserRole } from '@cartizen/contracts';
import type { FastifyRequest } from 'fastify';
import type { AuthContext } from './auth-context.js';

export const IS_PUBLIC_KEY = 'cartizen:is-public';
export const ROLES_KEY = 'cartizen:roles';

/**
 * Opts a route (or controller) out of authentication. Every other route
 * requires a session: the API is closed by default.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Restricts a route (or controller) to the given roles. */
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
