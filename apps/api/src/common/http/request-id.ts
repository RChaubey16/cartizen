import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const REQUEST_ID_HEADER = 'x-request-id';

const VALID_REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/;

type RequestWithId = IncomingMessage & { id?: unknown };

/**
 * Returns the request's correlation ID: a well-formed incoming `x-request-id`
 * header is reused (so IDs flow across services), otherwise a new UUID is made.
 * The ID is stored on the raw request so Fastify and the logger share it.
 *
 * @param req - The raw Node request.
 * @returns The request id.
 */
export function resolveRequestId(req: RequestWithId): string {
  if (typeof req.id === 'string' && req.id.length > 0) {
    return req.id;
  }
  const incoming = req.headers[REQUEST_ID_HEADER];
  const id =
    typeof incoming === 'string' && VALID_REQUEST_ID.test(incoming) ? incoming : randomUUID();
  req.id = id;
  return id;
}
