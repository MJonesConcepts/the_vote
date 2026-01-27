import type { Metadata } from 'next';
import { Roboto, Roboto_Mono } from 'next/font/google';
import { QueryProvider } from './providers';
import './globals.css';
import ToastHost from '@/components/ui/ToastHost';

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
  display: 'swap',
});

const robotoMono = Roboto_Mono({
  subsets: ['latin'],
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
      <body className="bg-background text-foreground">
        {/* Wrap everything with QueryProvider */}
        <QueryProvider>
          {children}
          <ToastHost />
        </QueryProvider>
      </body>
    </html>
  );
}
