const isProd = process.env.NODE_ENV === 'production';
const devAssetOrigin = process.env.NEXT_DEV_ASSET_ORIGIN?.trim();

// eslint-disable-next-line @typescript-eslint/no-require-imports
const withPWA = require('@ducanh2912/next-pwa').default({
  dest: 'public',
  disable: !isProd,
  register: true,
  skipWaiting: true,
  reloadOnOnline: true,
  workboxOptions: {
    disableDevLogs: true,
    runtimeCaching: [
      // API calls must always hit the network, especially auth and call setup.
      {
        urlPattern: /^https:\/\/api(?:-staging)?\.iswi\.co\.za\/api\/v1\/.*/i,
        handler: 'NetworkOnly',
        options: {
          cacheName: 'iswi-api-cache',
          plugins: [
            {
              cacheWillUpdate: async () => null,
            },
          ],
        },
      },
      // Cloudinary images
      {
        urlPattern: /^https:\/\/res\.cloudinary\.com\/.*/i,
        handler: 'CacheFirst',
        options: {
          cacheName: 'iswi-image-cache',
          expiration: { maxEntries: 500, maxAgeSeconds: 7 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      // Static assets — cache first
      {
        urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|ico|woff2?|ttf|otf)$/i,
        handler: 'CacheFirst',
        options: {
          cacheName: 'iswi-static-assets',
          expiration: { maxEntries: 300, maxAgeSeconds: 30 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
    ],
  },
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
  trailingSlash: true,
  async headers() {
    const serviceWorkerHeaders = [
      {
        key: 'Cache-Control',
        value: 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
      },
      { key: 'Pragma', value: 'no-cache' },
      { key: 'Expires', value: '0' },
      { key: 'Service-Worker-Allowed', value: '/' },
    ];

    return [
      {
        source: '/sw.js',
        headers: serviceWorkerHeaders,
      },
      {
        source: '/workbox-:hash.js',
        headers: serviceWorkerHeaders,
      },
    ];
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
  assetPrefix: !isProd && devAssetOrigin ? devAssetOrigin : undefined,
};

module.exports = withPWA(nextConfig);
