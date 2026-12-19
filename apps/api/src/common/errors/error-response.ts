import { HttpException } from '@nestjs/common';
import type { ErrorCode, ErrorDetail, ErrorResponse } from '@cartizen/contracts';
import { AppException } from './app.exception.js';

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

export type MappedError = { status: number; body: ErrorResponse };

/**
 * Maps any thrown value to the standard error envelope.
 * 4xx messages are passed through; 5xx are replaced with a generic message so
 * internals (SQL, stack traces, hostnames) never reach the client.
 */
export function toErrorResponse(exception: unknown, requestId?: string): MappedError {
  if (exception instanceof AppException) {
    return build(
      exception.getStatus(),
      exception.code,
      exception.message,
      exception.details,
      requestId,
    );
  }
  if (exception instanceof HttpException) {
    return fromStatus(exception.getStatus(), exception.message, requestId);
  }
  // Errors raised by Fastify itself (body parsing, payload size, content type).
  if (isClientErrorWithStatus(exception)) {
    return fromStatus(exception.statusCode, exception.message, requestId);
  }
  return build(500, 'INTERNAL_ERROR', 'Internal server error', undefined, requestId);
}

function fromStatus(status: number, message: string, requestId?: string): MappedError {
  if (status >= 500) {
    return status === 503
      ? build(503, 'SERVICE_UNAVAILABLE', 'Service unavailable', undefined, requestId)
      : build(status, 'INTERNAL_ERROR', 'Internal server error', undefined, requestId);
  }
  return build(status, CODE_BY_STATUS[status] ?? 'BAD_REQUEST', message, undefined, requestId);
}

function build(
  status: number,
  code: ErrorCode,
  message: string,
  details: ErrorDetail[] | undefined,
  requestId: string | undefined,
): MappedError {
  return {
    status,
    body: {
      error: {
        code,
        message,
        ...(details?.length ? { details } : {}),
        ...(requestId ? { requestId } : {}),
      },
    },
  };
}

function isClientErrorWithStatus(value: unknown): value is { statusCode: number; message: string } {
  if (typeof value !== 'object' || value === null) return false;
  const { statusCode, message } = value as { statusCode?: unknown; message?: unknown };
  return (
    typeof statusCode === 'number' &&
    statusCode >= 400 &&
    statusCode < 500 &&
    typeof message === 'string'
  );
}
