const isProd = process.env.NODE_ENV === 'production';
const internalHost = process.env.TAURI_DEV_HOST || 'localhost';
const isTauriDev = Boolean(process.env.TAURI_DEV_HOST);

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Ensure we're building a server app (PM2/Node) and not attempting a static export.
  output: 'standalone',
  trailingSlash: true,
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
