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

  static validation(details: ErrorDetail[]): AppException {
    return new AppException(
      'VALIDATION_FAILED',
      'Request validation failed',
      HttpStatus.BAD_REQUEST,
      details,
    );
  }

  static notFound(message = 'Resource not found'): AppException {
    return new AppException('NOT_FOUND', message, HttpStatus.NOT_FOUND);
  }

  static conflict(message: string, details?: ErrorDetail[]): AppException {
    return new AppException('CONFLICT', message, HttpStatus.CONFLICT, details);
  }

  static forbidden(message = 'You do not have access to this resource'): AppException {
    return new AppException('FORBIDDEN', message, HttpStatus.FORBIDDEN);
  }

  static unauthorized(message = 'Authentication required'): AppException {
    return new AppException('UNAUTHORIZED', message, HttpStatus.UNAUTHORIZED);
  }

  static rateLimited(message = 'Too many requests. Please try again later.'): AppException {
    return new AppException('RATE_LIMITED', message, HttpStatus.TOO_MANY_REQUESTS);
  }
}
