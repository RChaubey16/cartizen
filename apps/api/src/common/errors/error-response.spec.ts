import {
  BadRequestException,
  HttpException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it } from '@jest/globals';
import { ErrorResponseSchema } from '@cartizen/contracts';
import { AppException } from './app.exception.js';
import { toErrorResponse } from './error-response.js';

describe('toErrorResponse', () => {
  it('maps AppException with its code and details', () => {
    const { status, body } = toErrorResponse(
      AppException.validation([{ path: 'email', message: 'Invalid email' }]),
      'req-1',
    );
    expect(status).toBe(400);
    expect(body).toEqual({
      error: {
        code: 'VALIDATION_FAILED',
        message: 'Request validation failed',
        details: [{ path: 'email', message: 'Invalid email' }],
        requestId: 'req-1',
      },
    });
  });

  it('maps Nest HTTP exceptions by status', () => {
    expect(toErrorResponse(new NotFoundException('Cannot GET /nope')).body.error).toEqual({
      code: 'NOT_FOUND',
      message: 'Cannot GET /nope',
    });
    expect(toErrorResponse(new BadRequestException('bad')).body.error.code).toBe('BAD_REQUEST');
    expect(toErrorResponse(new HttpException('slow down', 429)).body.error.code).toBe(
      'RATE_LIMITED',
    );
  });

  it('hides messages of 5xx HTTP exceptions', () => {
    const { status, body } = toErrorResponse(
      new InternalServerErrorException('db password is hunter2'),
    );
    expect(status).toBe(500);
    expect(body.error.message).toBe('Internal server error');
  });

  it('maps Fastify client errors that carry a statusCode', () => {
    const fastifyError = Object.assign(new Error('Request body is too large'), {
      statusCode: 413,
    });
    expect(toErrorResponse(fastifyError)).toEqual({
      status: 413,
      body: { error: { code: 'BAD_REQUEST', message: 'Request body is too large' } },
    });
  });

  it('never leaks unknown errors', () => {
    const { status, body } = toErrorResponse(new Error('relation "users" does not exist'));
    expect(status).toBe(500);
    expect(body.error).toEqual({ code: 'INTERNAL_ERROR', message: 'Internal server error' });
  });

  it('always produces a contract-valid envelope', () => {
    for (const thrown of [new Error('x'), new NotFoundException(), 'a string', null]) {
      expect(ErrorResponseSchema.safeParse(toErrorResponse(thrown, 'id').body).success).toBe(true);
    }
  });
});
