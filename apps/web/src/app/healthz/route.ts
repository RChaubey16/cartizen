/**
 * GET /healthz: tells the container runtime that the web server answers. It doesn't call the
 * API, so a slow API can't get healthy web servers restarted.
 *
 * @returns 200 with "ok".
 */
export function GET(): Response {
  return new Response('ok', { headers: { 'cache-control': 'no-store' } });
}
