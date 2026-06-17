'use client';

/* eslint-disable @next/next/no-img-element */

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/store/auth';
import { useAppTheme } from '@/lib/appTheme';
import { Button } from '@/components/ui';
import ExpandableText from '@/components/text/ExpandableText';
import LoginPage from './auth/login/page';

export default function HomePage() {
  const router          = useRouter();
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const { theme }       = useAppTheme();
  const isDark          = theme === 'dark';
  const logoSrc         = isDark ? '/share/iswi-linc_logo_drk.png' : '/share/iswi-linc_logo.png';

  useEffect(() => {
    if (isAuthenticated) router.replace('/feed');
  }, [isAuthenticated, router]);

  if (isAuthenticated) return null;

  return (
    <div className="fixed inset-0 flex flex-col bg-background">

      {/* ── Header ── */}
      <header className="w-full border-b border-border bg-card shrink-0 z-10">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex h-24 items-center justify-between">
          <Link href="/" aria-label="Iswi-Linc">
            <img src={logoSrc} alt="Iswi-Linc" className="h-[4.5rem] w-auto object-contain py-1" />
          </Link>
          <p className="absolute left-1/2 -translate-x-1/2 text-base font-semibold text-muted-foreground italic hidden md:block">
            A Safe Place to use your Voice
          </p>
          <div className="flex items-center gap-2">
            <Link href="/feed/explore">
              <Button variant="ghost" size="sm">Explore</Button>
            </Link>
            <Link href="/auth/register">
              <Button size="sm">Join Iswi-Linc</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* ── Main: single scroll on mobile, two independent columns on desktop ── */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-y-auto lg:overflow-hidden">

        {/* Left — Positioning: natural height on mobile, independent scroll on desktop */}
        <div className="lg:w-1/2 lg:h-full lg:overflow-y-auto bg-gradient-to-br from-primary/10 via-transparent to-accent/10 relative flex flex-col justify-center px-8 lg:px-16 py-8 lg:py-12">
          <div
            className="absolute inset-0 opacity-10 bg-repeat pointer-events-none"
            style={{ backgroundImage: "url('/patterns/people_pattern.png')", backgroundSize: '240px' }}
          />

          <div className="relative z-10 max-w-lg">
            <span className="inline-block px-3 py-1 rounded-full bg-primary/15 text-primary text-xs font-semibold tracking-wide uppercase mb-4">
              100% Transparent
            </span>

            <h1 className="text-3xl lg:text-5xl font-bold text-foreground leading-tight mb-4">
              Communities that
              <br />
              <span className="text-gradient">Govern in Public.</span>
            </h1>

            <p className="text-base lg:text-lg text-muted-foreground mb-6 leading-relaxed">
              Iswi-Linc is a 100% transparent social-civic platform that works for you; not against you.
              Every vote, every decision, every debate recorded on a transparent public blockchain.
              No billionaire algorithms. No data harvesting.
            </p>

            {/* Features hidden on mobile — shown below the form instead */}
            <div className="hidden lg:block space-y-5 mb-8">
              <FeatureItem n="01" title="On-Chain Verified">
                Every vote cryptographically recorded and publicly verifiable. No one can alter the record.
              </FeatureItem>
              <FeatureItem n="02" title="Your Data Stays Yours">
                No data harvesting. No billionaire algorithms. No hidden governance.
              </FeatureItem>
              <FeatureItem n="03" title="Real Civic Governance">
                Drafts become Propositions. Propositions go to a public vote. Communities decide; in public.
              </FeatureItem>
            </div>

            <Link href="/feed/explore">
              <Button variant="outline" size="sm" className="w-full sm:w-auto">
                Explore without an account
              </Button>
            </Link>
          </div>
        </div>

        {/* Right — Login: natural height on mobile, independent scroll on desktop */}
        <div className="flex-1 lg:h-full lg:overflow-y-auto flex flex-col">
          <div className="flex-1 flex items-center justify-center px-0 py-4 sm:p-6 lg:p-12">
            <div className="w-screen max-w-none sm:w-full sm:max-w-md [&>div:first-child]:h-auto [&>div:first-child]:overflow-visible">
              <LoginPage />
            </div>
          </div>

          {/* Features shown below form on mobile only */}
          <div className="lg:hidden px-6 pb-10 space-y-5">
            <FeatureItem n="01" title="On-Chain Verified">
              Every vote cryptographically recorded and publicly verifiable. No one can alter the record.
            </FeatureItem>
            <FeatureItem n="02" title="Your Data Stays Yours">
              No data harvesting. No billionaire algorithms. No hidden governance.
            </FeatureItem>
            <FeatureItem n="03" title="Real Civic Governance">
              Drafts become Propositions. Propositions go to a public vote. Communities decide; in public.
            </FeatureItem>
            <Link href="/feed/explore">
              <Button variant="outline" size="sm" className="w-full mt-2">
                Explore without an account
              </Button>
            </Link>
          </div>
        </div>

      </div>
    </div>
  );
}

function FeatureItem({ n, title, children }: { n: string; title: string; children: string }) {
  return (
    <div className="flex items-start gap-4">
      <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center shrink-0 mt-0.5">
        <span className="text-primary font-bold text-sm">{n}</span>
      </div>
      <div>
        <p className="text-foreground font-semibold">{title}</p>
        <p className="text-muted-foreground text-sm mt-0.5">
          <ExpandableText text={children} />
        </p>
      </div>
    </div>
  );
}
