'use client';

import Link from 'next/link';
import { Vote } from 'lucide-react';
import { Button } from '@/components/ui';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col w-full min-h-screen">
      {/* Header */}
      <header className="w-full border-b border-border bg-card/95">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex h-16 items-center justify-between">
          <Link href="/feed" className="flex items-center gap-2" aria-label="Back to home feed">
            <img src='/icons/tv_logo.png' className="w-12  "/>
            <span className="text-xl font-bold text-foreground">The Vote</span>
          </Link>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground hidden sm:inline">New to The Vote?</span>
            <Link href="/auth/register">
              <Button variant="ghost" size="sm">Sign Up</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 flex">
        {/* Left side - Branding */}
        <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-primary/10 via-transparent to-accent/10 relative overflow-hidden">
          <div
            className="absolute inset-0 opacity-10 bg-repeat pointer-events-none"
            style={{ backgroundImage: "url('/patterns/people_pattern.png')", backgroundSize: '240px' }}
          />
          {/* Background effects */}
          <div className="absolute top-1/4 -left-20 w-96 h-96 bg-primary/20 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 -right-20 w-96 h-96 bg-accent/10 rounded-full blur-3xl" />

          <div className="relative z-10 flex flex-col justify-center px-16">
            <h1 className="text-4xl font-bold text-foreground mb-4">
              Democracy in
              <br />
              <span className="text-gradient">Your Hands</span>
            </h1>

            <p className="text-lg text-muted-foreground max-w-md">
              Join the conversation. Share your ideas. Vote on what matters.
              Together, we shape the future.
            </p>

            <div className="mt-12 space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
                  <span className="text-primary font-bold">1</span>
                </div>
                <p className="text-foreground">Share your ideas as Primers</p>
              </div>
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
                  <span className="text-primary font-bold">2</span>
                </div>
                <p className="text-foreground">Get 10 yays to become a Proposition</p>
              </div>
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
                  <span className="text-primary font-bold">3</span>
                </div>
                <p className="text-foreground">Vote and shape collective decisions</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right side - Auth form */}
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="w-full max-w-md">
            {/* Mobile logo */}
            <div className="lg:hidden flex justify-center mb-8">
              <Link href="/feed" className="flex items-center gap-3" aria-label="Back to home feed">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
                  <Vote className="w-6 h-6 text-primary-foreground" />
                </div>
                <span className="font-bold text-2xl text-foreground">
                  The Vote
                </span>
              </Link>
            </div>

            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
