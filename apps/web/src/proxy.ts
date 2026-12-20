import { type NextRequest, NextResponse } from 'next/server';
import { signInHref } from './lib/return-path';

const SESSION_COOKIES = ['__Host-cartizen_session', 'cartizen_session'];

/**
 * Sends visitors without a session cookie from private pages to sign-in, and back
 * afterwards. This only saves a wasted page load: the API checks every request itself.
 * The cookie is visible here because the shop and the API share a host.
 *
 * @param request - The page request.
 * @returns A redirect to sign-in, or the page.
 */
export function proxy(request: NextRequest): NextResponse {
  if (SESSION_COOKIES.some((name) => request.cookies.has(name))) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  return NextResponse.redirect(new URL(signInHref(pathname + search), request.url));
}

export const config = {
  matcher: [
    '/account/:path*',
    '/admin/:path*',
    '/agent-checkouts/:path*',
    '/checkout',
    '/orders/:path*',
  ],
};
