import type { FastifyReply } from 'fastify';
import type { AppConfig } from '../../config/app-config.js';

/** How long an anonymous cart lives after its last change. */
export const ANONYMOUS_CART_TTL_DAYS = 30;

/**
 * Names the anonymous cart cookie, with the `__Host-` prefix in production (see
 * the session cookie for why).
 *
 * @param config - The application configuration.
 * @returns The cookie name for this environment.
 */
export function cartCookieName(config: AppConfig): string {
  return config.isProduction ? '__Host-cartizen_cart' : 'cartizen_cart';
}

/**
 * Sets the anonymous cart cookie: HttpOnly, SameSite=Lax, Secure in production,
 * lasting as long as the cart.
 *
 * @param reply - The response to set the cookie on.
 * @param config - The application configuration.
 * @param token - The cart's secret token.
 * @returns Nothing; the Set-Cookie header is added to the reply.
 */
export function setCartCookie(reply: FastifyReply, config: AppConfig, token: string): void {
  void reply.setCookie(cartCookieName(config), token, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: ANONYMOUS_CART_TTL_DAYS * 86_400,
  });
}

/**
 * Tells the browser to delete the anonymous cart cookie (e.g. after it was merged at login).
 *
 * @param reply - The response to clear the cookie on.
 * @param config - The application configuration.
 * @returns Nothing; an expired Set-Cookie header is added to the reply.
 */
export function clearCartCookie(reply: FastifyReply, config: AppConfig): void {
  void reply.clearCookie(cartCookieName(config), {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    path: '/',
  });
}
