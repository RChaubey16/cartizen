import { type ErrorCode, type ErrorDetail, ErrorResponseSchema } from '@cartizen/contracts';

/** A failed API call, with the API's own code, message and field details. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'NETWORK_ERROR',
    message: string,
    readonly details: ErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Sends a request and reads the JSON answer. Throws ApiError when the API can't be reached
 * or answers with an error.
 *
 * @param url - The full URL.
 * @param init - The request options.
 * @returns The parsed body, or undefined for an empty answer.
 */
export async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Check your connection and try again.');
  }
  if (response.status === 204) return undefined as T;
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return body as T;
  const parsed = ErrorResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(response.status, 'INTERNAL_ERROR', 'Something went wrong on our side.');
  }
  const { code, message, details } = parsed.data.error;
  throw new ApiError(response.status, code, message, details);
}
