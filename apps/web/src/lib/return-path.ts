/**
 * Accepts only a path on this site, so a crafted link can't send people elsewhere after
 * they sign in.
 *
 * @param next - The path asked for, from the address.
 * @returns The path, or "/" when it is missing or points to another site.
 */
export function safeReturnPath(next: string | null | undefined): string {
  if (!next?.startsWith('/')) return '/';
  const base = 'http://shop.invalid';
  try {
    const url = new URL(next, base);
    return url.origin === base ? url.pathname + url.search : '/';
  } catch {
    return '/';
  }
}

/**
 * Builds the sign-in address that leads back to a page.
 *
 * @param path - The page to return to.
 * @param page - Sign in, or create an account.
 * @returns The address.
 */
export function signInHref(path: string, page: '/sign-in' | '/register' = '/sign-in'): string {
  return path === '/' ? page : `${page}?next=${encodeURIComponent(path)}`;
}

/**
 * Says why someone is asked to sign in.
 *
 * @param path - The page they will return to.
 * @returns One sentence, or null when they came by themselves.
 */
export function signInReason(path: string): string | null {
  if (path === '/') return null;
  if (path.startsWith('/checkout')) return 'Sign in to check out. Your cart is kept.';
  if (path.startsWith('/agent-checkouts/')) {
    return 'Sign in to review what your agent prepared. We’ll bring you back to it.';
  }
  if (path.startsWith('/account/orders') || path.startsWith('/orders/')) {
    return 'Sign in to see your orders. We’ll bring you back to them.';
  }
  return 'Sign in to continue. We’ll bring you back.';
}
