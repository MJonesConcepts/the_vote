'use client';

import Link from 'next/link';

export default function OfflinePage() {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-background px-6 text-center">
      <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-6">
        <svg className="w-8 h-8 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M18.364 5.636a9 9 0 010 12.728M15.536 8.464a5 5 0 010 7.072M3 3l18 18M10.465 10.465A3 3 0 0113 8m0 0a3 3 0 013 3m-6 0a3 3 0 003 3m-1.5 1.5L7.05 16.95A7 7 0 005.1 11.1" />
        </svg>
      </div>
      <h1 className="text-2xl font-bold text-foreground mb-2">You are offline</h1>
      <p className="text-muted-foreground mb-8 max-w-sm">
        No internet connection. Previously loaded content is available below.
        New content will load when you reconnect.
      </p>
      <Link
        href="/"
        className="px-6 py-3 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors"
      >
        Back to Iswi-Linc
      </Link>
    </div>
  );
}
