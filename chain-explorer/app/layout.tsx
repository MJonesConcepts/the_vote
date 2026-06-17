import type { Metadata } from "next";
import Script from 'next/script';
import localFont from "next/font/local";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "Iswi-Linc",
  description: "Public audit ledger for the Iswi-Linc civic blockchain. Independently verify votes, posts, and civic actions on-chain.",
  icons: { icon: '/iswi-linc-icon.png' },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
        <Script
          defer
          src="https://analytics.mariosonline.site/script.js"
          data-website-id="4ff7a055-ceee-4987-816a-3c8ffc64b584"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
