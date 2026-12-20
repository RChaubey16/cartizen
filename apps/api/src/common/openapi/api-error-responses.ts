import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { ErrorResponseSchema } from '@cartizen/contracts';

const DESCRIPTIONS: Record<number, string> = {
  400: 'Invalid request (VALIDATION_FAILED or BAD_REQUEST)',
  401: 'Authentication required',
  403: 'Not allowed',
  404: 'Not found',
  409: 'Conflict',
  429: 'Rate limited',
  503: 'Temporarily unavailable',
};

/**
 * Documents the standard error envelope for the given status codes in OpenAPI.
 *
 * @param statuses - The error statuses the route can return, e.g. 400, 404.
 * @returns A decorator for a route method or controller.
 */
export function ApiErrorResponses(...statuses: number[]): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ...statuses.map((status) =>
      ApiResponse({
        status,
        description: DESCRIPTIONS[status] ?? 'Error',
        standardSchema: ErrorResponseSchema,
      }),
    ),
  );
}
