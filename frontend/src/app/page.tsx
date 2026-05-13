'use client';

/* eslint-disable @next/next/no-img-element */

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/store/auth';
import { useAppTheme } from '@/lib/appTheme';
import { Button } from '@/components/ui';
import LoginPage from './auth/login/page';

export default function HomePage() {
  const router   = useRouter();
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const { theme } = useAppTheme();
  const isDark   = theme === 'dark';
  const logoSrc  = isDark ? '/icons/iswi_logo.png' : '/icons/iswi_logo_t.png';

  useEffect(() => {
    if (isAuthenticated) router.replace('/feed');
  }, [isAuthenticated, router]);

  if (isAuthenticated) return null;

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden">

      {/* ── Header ── */}
      <header className="w-full border-b border-border bg-card/95 sticky top-0 z-10">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex h-20 items-center justify-between">
          <Link href="/" aria-label="Iswi">
            <img src={logoSrc} alt="Iswi" className="h-16 w-auto object-contain py-1" />
          </Link>

          <p className="absolute left-1/2 -translate-x-1/2 text-lg font-semibold text-muted-foreground italic hidden md:block">
            A Safe Place to use your Voice
          </p>

          <div className="flex items-center gap-2">
            <Link href="/feed/explore">
              <Button variant="ghost" size="sm">Explore</Button>
            </Link>
            <Link href="/auth/register">
              <Button size="sm">Join Iswi</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* ── Main ── */}
      <main className="flex-1 flex flex-col lg:flex-row overflow-y-auto">

        {/* Left — Positioning */}
        <div className="lg:w-1/2 bg-gradient-to-br from-primary/10 via-transparent to-accent/10 relative overflow-hidden flex flex-col justify-center px-8 lg:px-16 py-12 lg:py-0">
          <div
            className="absolute inset-0 opacity-10 bg-repeat pointer-events-none"
            style={{ backgroundImage: "url('/patterns/people_pattern.png')", backgroundSize: '240px' }}
          />
          <div className="absolute top-1/4 -left-20 w-96 h-96 bg-primary/20 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 -right-20 w-96 h-96 bg-accent/10 rounded-full blur-3xl" />

          <div className="relative z-10 max-w-lg">
            <span className="inline-block px-3 py-1 rounded-full bg-primary/15 text-primary text-xs font-semibold tracking-wide uppercase mb-6">
              100% Transparent
            </span>

            <h1 className="text-4xl lg:text-5xl font-bold text-foreground leading-tight mb-6">
              Communities that
              <br />
              <span className="text-gradient">Govern in Public.</span>
            </h1>

            <p className="text-lg text-muted-foreground mb-8 leading-relaxed">
              Iswi is a social-civic platform that works for you; not against you.
              Every vote, every decision, every debate is recorded on a transparent
              public blockchain. No billionaire algorithms. No data harvesting.
              No opaque moderation.
            </p>

            <div className="space-y-5 mb-10">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-primary font-bold text-sm">01</span>
                </div>
                <div>
                  <p className="text-foreground font-semibold">On-Chain Verified</p>
                  <p className="text-muted-foreground text-sm mt-0.5">
                    Every vote and decision is cryptographically recorded and publicly
                    verifiable. No one can alter the record.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-primary font-bold text-sm">02</span>
                </div>
                <div>
                  <p className="text-foreground font-semibold">Your Data Stays Yours</p>
                  <p className="text-muted-foreground text-sm mt-0.5">
                    We do not sell your data or profile you for advertisers.
                    Iswi is the alternative to handing your data to billionaires.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-primary font-bold text-sm">03</span>
                </div>
                <div>
                  <p className="text-foreground font-semibold">Real Civic Governance</p>
                  <p className="text-muted-foreground text-sm mt-0.5">
                    Drafts become Propositions. Propositions go to a public vote.
                    Communities make real decisions | in public.
                  </p>
                </div>
              </div>
            </div>

            <Link href="/feed/explore">
              <Button variant="outline" size="lg" className="w-full sm:w-auto">
                Explore without an account
              </Button>
            </Link>
          </div>
        </div>

        {/* Right — Login form */}
        <div className="flex-1 flex items-center justify-center p-8 lg:p-12">
          <div className="w-full max-w-md [&>div:first-child]:h-auto [&>div:first-child]:overflow-visible">
            <div className="lg:hidden flex justify-center mb-8">
              <img src={logoSrc} alt="Iswi" className="h-10 w-auto object-contain" />
            </div>
            <LoginPage />
          </div>
        </div>

      </main>
    </div>
  );
}
