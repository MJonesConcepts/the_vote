'use client';

import { useState, useRef, useEffect } from 'react';
import { AlertTriangle, X, ChevronDown } from 'lucide-react';
import { clsx } from 'clsx';
import { Button } from '@/components/ui';

interface TermsModalProps {
  open: boolean;
  onAgree: () => void;
  onDecline: () => void;
  isLoading?: boolean;
}

export function TermsModal({ open, onAgree, onDecline, isLoading }: TermsModalProps) {
  const [hasScrolled, setHasScrolled] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setHasScrolled(false);
      setAgreed(false);
    }
  }, [open]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollHeight - el.scrollTop <= el.clientHeight + 48) {
      setHasScrolled(true);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl bg-card border border-border shadow-2xl max-h-[92vh] flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-lg font-display font-bold text-foreground">Terms &amp; Conditions</h2>
          <button
            onClick={onDecline}
            className="text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-6 py-5 space-y-6 text-sm leading-relaxed"
        >

          {/* ── ALPHA BANNER ── */}
          <div className="rounded-xl border-2 border-amber-500/60 bg-amber-500/10 p-5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p className="font-bold text-amber-300 text-base">
                  ALPHA VERSION — READ BEFORE YOU CONTINUE
                </p>
                <p className="text-amber-200/90">
                  You are entering an early alpha test of Iswi. The platform is real, but it is not finished.
                </p>
                <ul className="space-y-2 text-amber-200/80">
                  <li>
                    <span className="font-semibold text-amber-300">All data may be wiped.</span>{' '}
                    Profiles, posts, votes, and all content could be reset at any time without notice as we build and improve the platform.
                  </li>
                  <li>
                    <span className="font-semibold text-amber-300">The blockchain (Iswi-Linc) may be reset.</span>{' '}
                    The Chain is live and functional, but an alpha reset may include clearing the entire ledger to deploy structural improvements.
                  </li>
                  <li>
                    <span className="font-semibold text-amber-300">Features will break.</span>{' '}
                    Bugs, missing features, and rough edges are expected. That is normal in alpha.
                  </li>
                  <li>
                    <span className="font-semibold text-amber-300">Nothing here is permanent yet.</span>{' '}
                    Do not make any personal, civic, or financial decision based on records generated during this alpha phase.
                  </li>
                </ul>
                <p className="text-amber-200/90 pt-1">
                  We are building this in the open because we believe that is the honest way to build something that is supposed to be about honesty.{' '}
                  <span className="font-semibold text-amber-300">Welcome. We are glad you are here. Help us get this right.</span>
                </p>
                <p className="text-amber-200/70 text-xs">
                  All alpha participants will be notified and invited to create permanent accounts when production launches.
                </p>
              </div>
            </div>
          </div>

          {/* ── WHAT YOU ARE AGREEING TO ── */}
          <section className="space-y-3">
            <h3 className="font-semibold text-foreground text-base">What you are agreeing to</h3>

            <div className="space-y-4 text-muted-foreground">
              <div>
                <p className="font-medium text-foreground mb-1">Everything you do becomes a permanent public record.</p>
                <p>
                  Every vote, post, and interaction is recorded to The Chain — an append-only ledger that cannot be altered after the fact, by us or anyone else. This immutability is the core feature of Iswi. If you are not comfortable with your civic participation being on permanent public record, Iswi is not the right platform for you. We respect that.
                </p>
              </div>

              <div>
                <p className="font-medium text-foreground mb-1">Your vote, once cast, cannot be deleted.</p>
                <p>
                  You can change your position, post a follow-up, or say you changed your mind — but the record that you voted a certain way at a certain time will remain permanently. This protects the integrity of the record for everyone, including you.
                </p>
              </div>

              <div>
                <p className="font-medium text-foreground mb-1">You are who you say you are.</p>
                <p>
                  You may use a display name, but you may not impersonate another person. Your account identity is linked to your participation record on The Chain. The identity you register with is the identity that will always be on record — make sure it is accurate.
                </p>
              </div>

              <div>
                <p className="font-medium text-foreground mb-1">You will use Iswi in good faith.</p>
                <p>
                  Coordinated manipulation, bot activity, fake voting, and deliberate disinformation are not permitted. Bad-faith activity is detectable by design and permanently recorded.
                </p>
              </div>

              <div>
                <p className="font-medium text-foreground mb-1">You are 18 or older.</p>
                <p>
                  Iswi is for adults only. By registering, you confirm you are at least 18 years of age.
                </p>
              </div>
            </div>
          </section>

          {/* ── YOUR DATA ── */}
          <section className="space-y-3">
            <h3 className="font-semibold text-foreground text-base">Your data</h3>
            <div className="text-muted-foreground space-y-2">
              <p>We collect only what is needed to run the platform: your display name, email (for account recovery only), and your interaction history (which is part of the public Chain record).</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>We do not sell your personal data.</li>
                <li>We do not run advertising based on your profile or behaviour.</li>
                <li>We do not share your email with third parties.</li>
                <li>We do not use your data to train external AI models.</li>
              </ul>
              <p>
                If you delete your account, your private data is removed. Your Chain records — the actions themselves — remain as part of the permanent public ledger, in pseudonymous form, for the purposes of historical integrity.
              </p>
            </div>
          </section>

          {/* ── YOUR CONTENT ── */}
          <section className="space-y-3">
            <h3 className="font-semibold text-foreground text-base">Your content</h3>
            <p className="text-muted-foreground">
              You retain full copyright over everything you post. By submitting content to Iswi, you grant us a non-exclusive, royalty-free licence to display and archive it on the platform. We do not claim ownership and we do not sell or sublicense your content.
            </p>
          </section>

          {/* ── HOW ISWI IS FUNDED ── */}
          <section className="space-y-3">
            <h3 className="font-semibold text-foreground text-base">How Iswi is funded</h3>
            <p className="text-muted-foreground">
              Iswi is operated on a reinvestment-first basis. It does not exist to generate profit for shareholders. Every rand that flows through Iswi goes back into the platform and the community it serves. Infrastructure is provided by Iswi SA Compute (a separate for-profit entity), which means Iswi itself carries no infrastructure profit motive. Iswi is currently applying for Public Benefit Organisation (PBO) status.
            </p>
          </section>

          {/* ── FULL TERMS LINK ── */}
          <div className="rounded-xl border border-border bg-muted/30 p-4 text-center">
            <p className="text-muted-foreground text-xs">
              This is a summary of the key points. The full Terms &amp; Conditions — 21 sections covering governing law, liability, dispute resolution, and more — are available at{' '}
              <a href="/transparency" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                iswi.co.za/transparency
              </a>.
            </p>
          </div>

          {/* Scroll anchor */}
          <div className="h-2" aria-hidden />
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border shrink-0 space-y-3">
          {!hasScrolled && (
            <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground animate-pulse">
              <ChevronDown className="w-3.5 h-3.5" />
              Scroll to the bottom to enable your agreement
              <ChevronDown className="w-3.5 h-3.5" />
            </div>
          )}

          <label
            className={clsx(
              'flex items-start gap-3 cursor-pointer rounded-xl p-3 border transition-colors',
              hasScrolled
                ? 'border-border hover:border-primary/50 hover:bg-muted/30'
                : 'border-transparent opacity-40 pointer-events-none select-none'
            )}
          >
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-primary shrink-0"
            />
            <span className="text-sm text-foreground">
              I have read and understood these Terms &amp; Conditions, including the Alpha disclaimer. I confirm I am 18 or older and I agree to participate.
            </span>
          </label>

          <div className="flex gap-3">
            <Button
              variant="ghost"
              onClick={onDecline}
              className="flex-1"
              disabled={isLoading}
            >
              Decline
            </Button>
            <Button
              onClick={onAgree}
              className="flex-1"
              disabled={!agreed || !hasScrolled || isLoading}
              isLoading={isLoading}
            >
              I Agree &amp; Create Account
            </Button>
          </div>
        </div>

      </div>
    </div>
  );
}
