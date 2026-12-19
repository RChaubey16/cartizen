import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { Actor } from '../audit/actor.js';

/** The authenticated admin plus the request id, for audit entries. Use on authenticated routes only. */
export const CurrentActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Actor => {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    if (!request.auth) {
      throw new Error('CurrentActor used on a route without authentication');
    }
    return { userId: request.auth.userId, requestId: String(request.id) };
  },
);
