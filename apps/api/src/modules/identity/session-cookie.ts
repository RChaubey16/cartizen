import type { FastifyReply } from 'fastify';
import type { AppConfig } from '../../config/app-config.js';
import type { IssuedSession } from './session.service.js';

/**
 * In production the `__Host-` prefix makes browsers require Secure, Path=/ and
 * no Domain, so subdomains can't set or overwrite the cookie. Plain HTTP
 * development can't use it.
 */
export function sessionCookieName(config: AppConfig): string {
  return config.isProduction ? '__Host-cartizen_session' : 'cartizen_session';
}

export function setSessionCookie(reply: FastifyReply, config: AppConfig, session: IssuedSession) {
  void reply.setCookie(sessionCookieName(config), session.token, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    path: '/',
    expires: session.expiresAt,
  });
}

export function clearSessionCookie(reply: FastifyReply, config: AppConfig) {
  void reply.clearCookie(sessionCookieName(config), {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    path: '/',
  });
}
