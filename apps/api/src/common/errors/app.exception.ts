import { HttpException, HttpStatus } from '@nestjs/common';
import type { ErrorCode, ErrorDetail } from '@cartizen/contracts';

/**
 * The exception type for expected application errors. Its code, message and
 * details are safe to show to clients.
 */
export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    message: string,
    status: HttpStatus,
    readonly details?: ErrorDetail[],
  ) {
    super(message, status);
  }

  /**
   * Creates a 400 VALIDATION_FAILED error listing what was wrong with the input.
   *
   * @param details - One entry per invalid field.
   * @returns The exception to throw.
   */
  static validation(details: ErrorDetail[]): AppException {
    return new AppException(
      'VALIDATION_FAILED',
      'Request validation failed',
      HttpStatus.BAD_REQUEST,
      details,
    );
  }

  /**
   * Creates a 404 NOT_FOUND error. Also used for resources the caller may not see,
   * so their existence is not revealed.
   *
   * @param message - The client-safe message.
   * @returns The exception to throw.
   */
  static notFound(message = 'Resource not found'): AppException {
    return new AppException('NOT_FOUND', message, HttpStatus.NOT_FOUND);
  }

  /**
   * Creates a 409 CONFLICT error for requests that clash with current state
   * (taken slugs, insufficient stock, invalid status changes).
   *
   * @param message - The client-safe message.
   * @param details - Optional per-field explanations.
   * @returns The exception to throw.
   */
  static conflict(message: string, details?: ErrorDetail[]): AppException {
    return new AppException('CONFLICT', message, HttpStatus.CONFLICT, details);
  }

  /**
   * Creates a 403 FORBIDDEN error for authenticated callers who lack permission.
   *
   * @param message - The client-safe message.
   * @returns The exception to throw.
   */
  static forbidden(message = 'You do not have access to this resource'): AppException {
    return new AppException('FORBIDDEN', message, HttpStatus.FORBIDDEN);
  }

  /**
   * Creates a 401 UNAUTHORIZED error for missing, invalid or expired credentials.
   *
   * @param message - The client-safe message.
   * @returns The exception to throw.
   */
  static unauthorized(message = 'Authentication required'): AppException {
    return new AppException('UNAUTHORIZED', message, HttpStatus.UNAUTHORIZED);
  }

  /**
   * Creates a 429 RATE_LIMITED error for callers over a rate limit.
   *
   * @param message - The client-safe message.
   * @returns The exception to throw.
   */
  static rateLimited(message = 'Too many requests. Please try again later.'): AppException {
    return new AppException('RATE_LIMITED', message, HttpStatus.TOO_MANY_REQUESTS);
  }

  /**
   * Creates a 503 SERVICE_UNAVAILABLE error, e.g. when an external provider is down or
   * not configured.
   *
   * @param message - The client-safe message.
   * @returns The exception to throw.
   */
  static unavailable(message: string): AppException {
    return new AppException('SERVICE_UNAVAILABLE', message, HttpStatus.SERVICE_UNAVAILABLE);
  }
}
