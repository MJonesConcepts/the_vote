const isProd = process.env.NODE_ENV === 'production';
const internalHost = process.env.TAURI_DEV_HOST || 'localhost';
const isTauriDev = Boolean(process.env.TAURI_DEV_HOST);

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Ensure we're building a server app (PM2/Node) and not attempting a static export.
  output: 'standalone',
  trailingSlash: true,
  async rewrites() {
    // Dev-only proxy so mobile LAN HTTPS (`https://10.x.x.x:3000`) can talk to the
    // backend that is typically plain HTTP on :3001 without mixed-content/TLS issues.
    if (isProd) return [];
    return [
      {
        source: '/api/v1/:path*',
        destination: 'http://127.0.0.1:3001/api/v1/:path*',
      },
      {
        // Ensure the Engine.IO base path keeps a trailing slash.
        source: '/socket.io',
        destination: 'http://127.0.0.1:3001/socket.io/',
      },
      {
        // Socket.IO (polling endpoints) for memos/calls/presence
        source: '/socket.io/:path*',
        destination: 'http://127.0.0.1:3001/socket.io/:path*',
      },
    ];
  },
  async headers() {
    // Prevent upstream/proxy/CDN caching from pinning clients to an old UI build.
    // Keep `_next/static` long-cacheable; force everything else to no-store.
    return [
      {
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store, max-age=0, must-revalidate' },
        ],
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
  // Keep explicit host only for Tauri dev; web/LAN clients need relative asset URLs.
  assetPrefix: isProd ? undefined : isTauriDev ? `http://${internalHost}:3000` : undefined,
};

module.exports = nextConfig;
