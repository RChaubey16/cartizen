import { type ArgumentsHost, Catch, type ExceptionFilter } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { toErrorResponse } from './error-response.js';

/** Turns every error from an HTTP handler into the standard error envelope. */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(@InjectPinoLogger(GlobalExceptionFilter.name) private readonly logger: PinoLogger) {}

  /**
   * Sends the standard error envelope for any error thrown while handling an HTTP
   * request, and logs 5xx errors with their request id. Non-HTTP contexts are rethrown.
   *
   * @param exception - Whatever was thrown.
   * @param host - Nest's handle on the current request and response.
   * @returns Nothing; the response is sent on the reply.
   */
  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      throw exception;
    }
    const http = host.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const reply = http.getResponse<FastifyReply>();

    const { status, body } = toErrorResponse(exception, request.id);
    if (status >= 500) {
      this.logger.error({ err: exception, requestId: request.id }, 'Unhandled error');
    }
    void reply.status(status).send(body);
  }
}
