import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@cartizen/contracts';
import type { AppConfig } from '../../config/app-config.js';
import type { AuthContext } from './auth-context.js';
import { IS_PUBLIC_KEY, OPTIONAL_AUTH_KEY, ROLES_KEY } from './auth.decorators.js';
import { AuthGuard } from './auth.guard.js';
import type { SessionService } from './session.service.js';

const customer: AuthContext = {
  userId: 'u1',
  email: 'c@example.com',
  name: 'C',
  role: 'CUSTOMER',
  sessionId: 's1',
  tokenHash: 'h',
  csrfToken: 'csrf-ok',
};

type Metadata = { public?: boolean; optional?: boolean; roles?: UserRole[] };

function contextFor(
  request: { method: string; cookies: Record<string, string>; headers: Record<string, string> },
  metadata: Metadata,
): { context: ExecutionContext; request: typeof request & { auth?: AuthContext } } {
  const handler = () => undefined;
  Reflect.defineMetadata(IS_PUBLIC_KEY, metadata.public, handler);
  Reflect.defineMetadata(ROLES_KEY, metadata.roles, handler);
  Reflect.defineMetadata(OPTIONAL_AUTH_KEY, metadata.optional, handler);
  const context = {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, request };
}

describe('AuthGuard', () => {
  let resolve: jest.Mock<(token: string) => Promise<AuthContext | null>>;
  let guard: AuthGuard;

  beforeEach(() => {
    resolve = jest.fn(async (token: string) => (token === 'valid' ? customer : null));
    const sessions = {
      resolve,
      verifyCsrfToken: (auth: AuthContext, submitted: unknown) => submitted === auth.csrfToken,
    } as unknown as SessionService;
    guard = new AuthGuard(new Reflector(), sessions, { isProduction: false } as AppConfig);
  });

  const run = (method: string, cookie: string | undefined, metadata: Metadata, csrf?: string) => {
    const { context, request } = contextFor(
      {
        method,
        cookies: cookie ? { cartizen_session: cookie } : {},
        headers: csrf ? { 'x-csrf-token': csrf } : {},
      },
      metadata,
    );
    return { result: guard.canActivate(context), request };
  };

  it('lets public routes through without looking up a session', async () => {
    await expect(run('POST', undefined, { public: true }).result).resolves.toBe(true);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('rejects missing and unknown sessions with UNAUTHORIZED', async () => {
    await expect(run('GET', undefined, {}).result).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(run('GET', 'forged', {}).result).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('attaches the caller to the request', async () => {
    const { result, request } = run('GET', 'valid', {});
    await expect(result).resolves.toBe(true);
    expect(request.auth).toBe(customer);
  });

  it('requires the CSRF token on state-changing methods only', async () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      await expect(run(method, 'valid', {}).result).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(run(method, 'valid', {}, 'wrong').result).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      await expect(run(method, 'valid', {}, 'csrf-ok').result).resolves.toBe(true);
    }
    await expect(run('GET', 'valid', {}).result).resolves.toBe(true);
  });

  it('enforces @Roles', async () => {
    await expect(run('GET', 'valid', { roles: ['ADMIN'] }).result).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(run('GET', 'valid', { roles: ['CUSTOMER', 'ADMIN'] }).result).resolves.toBe(true);
  });

  it('lets anonymous callers through optional-auth routes without attaching anyone', async () => {
    const { result, request } = run('POST', undefined, { optional: true });
    await expect(result).resolves.toBe(true);
    expect(request.auth).toBeUndefined();
    await expect(run('POST', 'expired', { optional: true }).result).resolves.toBe(true);
  });

  it('still requires the CSRF token for signed-in callers on optional-auth routes', async () => {
    await expect(run('POST', 'valid', { optional: true }).result).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    const { result, request } = run('POST', 'valid', { optional: true }, 'csrf-ok');
    await expect(result).resolves.toBe(true);
    expect(request.auth).toBe(customer);
  });
});
