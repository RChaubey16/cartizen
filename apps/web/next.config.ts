import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

/** Sent with every page. The API sets its own. */
const SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  // Browsers ignore it over plain HTTP, so it is harmless in development.
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  {
    key: 'Content-Security-Policy',
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  },
];

const config: NextConfig = {
  // The browser tests use their own folder, so they can run beside `next dev`.
  distDir: process.env['NEXT_DIST_DIR'] ?? '.next',
  // The Docker image runs the self-contained server; `next start` can't run that output.
  ...(process.env['NEXT_OUTPUT'] === 'standalone'
    ? {
        output: 'standalone' as const,
        outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
      }
    : {}),
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // Only these hosts go through the image optimizer. Keep in step with OPTIMIZED_IMAGE_HOSTS.
    remotePatterns: [
      { protocol: 'https', hostname: 'picsum.photos' },
      { protocol: 'https', hostname: 'fastly.picsum.photos' },
    ],
  },
  /**
   * Adds the security headers to every response.
   *
   * @returns The header rules.
   */
  headers: async () => [{ source: '/:path*', headers: SECURITY_HEADERS }],
};

export default config;
