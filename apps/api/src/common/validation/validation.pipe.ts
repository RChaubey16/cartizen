import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { ErrorDetail } from '@cartizen/contracts';
import { AppException } from '../errors/app.exception.js';

/**
 * Creates the global validation pipe. It validates any parameter declared with a
 * schema, e.g. `@Body({ schema: CreateProductSchema })`, and converts issues into the
 * standard VALIDATION_FAILED error.
 *
 * @returns The configured pipe.
 */
export function createValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) => AppException.validation(issues.map(toErrorDetail)),
  });
}

/**
 * Converts one schema issue into an error detail with a dotted field path
 * (e.g. `variants.0.sku`).
 *
 * @param issue - The Standard Schema validation issue.
 * @returns The client-facing detail; the path is omitted for whole-object issues.
 */
export function toErrorDetail(issue: StandardSchemaV1.Issue): ErrorDetail {
  const path = (issue.path ?? [])
    .map((segment) => (typeof segment === 'object' ? segment.key : segment))
    .map(String)
    .join('.');
  return path ? { path, message: issue.message } : { message: issue.message };
}
