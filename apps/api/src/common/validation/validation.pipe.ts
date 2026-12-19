import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { ErrorDetail } from '@cartizen/contracts';
import { AppException } from '../errors/app.exception.js';

/**
 * Global validation pipe. Validates any parameter declared with a schema, e.g.
 * `@Body({ schema: CreateProductSchema })`, and converts issues into the
 * standard VALIDATION_FAILED error.
 */
export function createValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) => AppException.validation(issues.map(toErrorDetail)),
  });
}

export function toErrorDetail(issue: StandardSchemaV1.Issue): ErrorDetail {
  const path = (issue.path ?? [])
    .map((segment) => (typeof segment === 'object' ? segment.key : segment))
    .map(String)
    .join('.');
  return path ? { path, message: issue.message } : { message: issue.message };
}
