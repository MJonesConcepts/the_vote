import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import Script from 'next/script';
import { QueryProvider } from './providers';
import './globals.css';
import ToastHost from '@/components/ui/ToastHost';
import GlobalCallListener from '@/components/calls/GlobalCallListener';
import PresenceManager from '@/components/presence/PresenceManager';
import OfflineSyncManager from '@/components/offline/OfflineSyncManager';
import AndroidBridge from '@/components/android/AndroidBridge';
import AndroidBackButton from '@/components/mobile/AndroidBackButton';
import MobileShellProbe from '@/components/mobile/MobileShellProbe';
import MobileDeepLinkHandler from '@/components/mobile/MobileDeepLinkHandler';

// This app is highly user-specific (auth, sockets, notifications). If Next marks
// segments as fully static, upstream caches/CDNs can serve stale HTML/RSC for a
// long time, making deployments appear to "not apply".
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const roboto = localFont({
  src: [
    {
      path: '../../public/fonts/Roboto-VariableFont_wdth,wght.ttf',
      weight: '100 900',
      style: 'normal',
    },
    {
      path: '../../public/fonts/Roboto-Italic-VariableFont_wdth,wght.ttf',
      weight: '100 900',
      style: 'italic',
    },
  ],
  variable: '--font-roboto',
  display: 'swap',
});

const robotoMono = localFont({
  src: [
    {
      path: '../../public/fonts/RobotoMono-VariableFont_wght.ttf',
      weight: '100 700',
      style: 'normal',
    },
    {
      path: '../../public/fonts/RobotoMono-Italic-VariableFont_wght.ttf',
      weight: '100 700',
      style: 'italic',
    },
  ],
  variable: '--font-roboto-mono',
  display: 'swap',
});

const BASE_URL = 'https://home.iswi.co.za';

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),

  title: {
    default: 'Iswi-Linc | A Safe Place to use your Voice',
    template: '%s | Iswi-Linc',
  },
  description:
    'Iswi-Linc is a 100% transparent social-civic platform for adults who want a platform that works for them and not against them. No billionaire algorithms; your data stays yours. Debate, vote, and hold civic decisions accountable on-chain.',
  keywords: [
    'civic engagement', 'voting', 'democracy', 'South Africa', 'Africa',
    'propositions', 'community', 'transparent governance', 'blockchain voting',
    'civic tech', 'social platform', 'public discourse', 'iswi', 'isiZulu',
    'online voting', 'civic participation', 'accountability', 'public policy',
  ],
  authors: [{ name: 'Iswi-Linc', url: BASE_URL }],
  creator: 'Iswi-Linc',
  publisher: 'Iswi-Linc',

  openGraph: {
    type: 'website',
    locale: 'en_ZA',
    url: BASE_URL,
    siteName: 'Iswi-Linc',
    title: 'Iswi-Linc | A Safe Place to use your Voice',
    description:
      'A 100% transparent social-civic platform that works for you, not against you. An alternative to handing your data to billionaires; debate, vote, and hold civic decisions accountable on-chain.',
    images: [
      {
        url: '/share/iswi-linc_logo.png',
        width: 1280,
        height: 800,
        alt: 'Iswi-Linc | A Safe Place to use your Voice',
      },
    ],
  },

  twitter: {
    card: 'summary_large_image',
    title: 'Iswi-Linc | A Safe Place to use your Voice',
    description: 'Africa\'s civic engagement platform. Debate, vote, and hold decisions accountable on-chain.',
    images: ['/share/iswi-linc_logo.png'],
    creator: '@iswiplatform',
    site: '@iswiplatform',
  },

  icons: {
    icon: '/share/iswi-linc_icon.png',
    shortcut: '/share/iswi-linc_icon.png',
    apple: '/share/iswi-linc_icon.png',
  },

  manifest: '/manifest.json',

  alternates: {
    canonical: BASE_URL,
    languages: {
      'en-ZA': BASE_URL,
      'en': BASE_URL,
    },
  },

  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },

  category: 'civic technology',
};

export const viewport: Viewport = {
  width:        'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor:   '#0c1410',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Iswi-Linc',
    alternateName: ['Iswi-Linc Platform', 'Iswi Platform', 'iswi.co.za'],
    url: BASE_URL,
    description: 'A 100% transparent social-civic platform | A safe place to use your voice.',
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${BASE_URL}/search?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Iswi-Linc',
      url: BASE_URL,
      logo: { '@type': 'ImageObject', url: `${BASE_URL}/share/iswi-linc_logo.png` },
      sameAs: ['https://iswi.africa', 'https://iswi.co.za'],
    },
  };

  return (
    <html lang="en">
      <body className={`${roboto.variable} ${robotoMono.variable} bg-background text-foreground`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <Script
          defer
          src="https://analytics.mariosonline.site/script.js"
          data-website-id="d06ad6ce-2fde-4d89-a883-8ff0b318706c"
          strategy="afterInteractive"
        />
        {/* Wrap everything with QueryProvider */}
        <QueryProvider>
          <OfflineSyncManager />
          <GlobalCallListener />
          <PresenceManager />
          <AndroidBridge />
          <AndroidBackButton />
          <MobileShellProbe />
          {children}
          <ToastHost />
        </QueryProvider>
      </body>
    </html>
  );
}
