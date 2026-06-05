import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/feed/explore',
          '/propositions',
          '/communities',
          '/drafts',
          '/ballot-box',
          '/the-floor',
          '/primers',
          '/transparency',
          '/iswi-linc',
          '/search',
          '/profile/',
          '/posts/',
          '/propositions/',
        ],
        disallow: [
          '/feed$',
          '/feed/',
          '/settings/',
          '/memos/',
          '/notifications/',
          '/auth/',
          '/create/',
          '/the-floor/upload',
          '/the-floor/settings',
          '/the-floor/history',
        ],
      },
    ],
    sitemap: 'https://home.iswi.co.za/sitemap.xml',
    host: 'https://home.iswi.co.za',
  };
}
