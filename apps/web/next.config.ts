import type { NextConfig } from 'next';

const config: NextConfig = {
  // The browser tests use their own folder, so they can run beside `next dev`.
  distDir: process.env['NEXT_DIST_DIR'] ?? '.next',
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // Only these hosts go through the image optimizer. Keep in step with OPTIMIZED_IMAGE_HOSTS.
    remotePatterns: [
      { protocol: 'https', hostname: 'picsum.photos' },
      { protocol: 'https', hostname: 'fastly.picsum.photos' },
    ],
  },
};

export default config;
