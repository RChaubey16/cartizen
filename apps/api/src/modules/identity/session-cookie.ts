import type { FastifyReply } from 'fastify';
import type { AppConfig } from '../../config/app-config.js';
import type { IssuedSession } from './session.service.js';

/**
 * Names the session cookie. In production the `__Host-` prefix makes browsers
 * require Secure, Path=/ and no Domain, so subdomains can't set or overwrite the
 * cookie. Plain HTTP development can't use it.
 *
 * @param config - The application configuration.
 * @returns The cookie name for this environment.
 */
export function sessionCookieName(config: AppConfig): string {
  return config.isProduction ? '__Host-cartizen_session' : 'cartizen_session';
}

/**
 * Sets the session cookie on the response: HttpOnly (no script access), SameSite=Lax,
 * Secure in production, and expiring with the session.
 *
 * @param reply - The response to set the cookie on.
 * @param config - The application configuration.
 * @param session - The newly issued session.
 * @returns Nothing; the Set-Cookie header is added to the reply.
 */
export function setSessionCookie(reply: FastifyReply, config: AppConfig, session: IssuedSession) {
  void reply.setCookie(sessionCookieName(config), session.token, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    path: '/',
    expires: session.expiresAt,
  });
}

/**
 * Tells the browser to delete the session cookie, using the same attributes it was set with.
 *
 * @param reply - The response to clear the cookie on.
 * @param config - The application configuration.
 * @returns Nothing; an expired Set-Cookie header is added to the reply.
 */
export function clearSessionCookie(reply: FastifyReply, config: AppConfig) {
  void reply.clearCookie(sessionCookieName(config), {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    path: '/',
  });
}
