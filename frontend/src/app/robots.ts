import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/settings/',
          '/memos/',
          '/notifications/',
          '/auth/',
          '/create/',
          '/ballot-box/',
          '/the-floor/upload',
          '/the-floor/settings',
        ],
      },
    ],
    sitemap: 'https://home.iswi.co.za/sitemap.xml',
    host: 'https://home.iswi.co.za',
  };
}
