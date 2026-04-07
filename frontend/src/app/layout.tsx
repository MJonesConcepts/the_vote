import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { QueryProvider } from './providers';
import './globals.css';
import ToastHost from '@/components/ui/ToastHost';
import GlobalCallListener from '@/components/calls/GlobalCallListener';
import PresenceManager from '@/components/presence/PresenceManager';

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

export const metadata: Metadata = {
  title: 'The Vote',
  description: 'A social platform for civic engagement, voting, and meaningful discourse.',
  keywords: ['voting', 'democracy', 'social media', 'civic engagement', 'polls'],
  icons: {
    icon: [
      { url: '/icons/icon_tv_logo_32x32.png', media: '(prefers-color-scheme: light)' },
      { url: '/icons/icon_tv_logo_32x32.png', media: '(prefers-color-scheme: dark)' },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${roboto.variable} ${robotoMono.variable} bg-background text-foreground`}>
        {/* Wrap everything with QueryProvider */}
        <QueryProvider>
          <GlobalCallListener />
          <PresenceManager />
          {children}
          <ToastHost />
        </QueryProvider>
      </body>
    </html>
  );
}
