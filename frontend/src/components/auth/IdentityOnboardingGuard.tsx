'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { identityVerification } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

const IDENTITY_ONBOARDING_PATH = '/settings?tab=identity&onboarding=1';
const ALLOWED_PREFIXES = [
  '/auth',
  '/settings',
  '/transparency',
  '/iswi-linc',
  '/android-download',
  '/downloads',
];

function isAllowedOnboardingPath(pathname: string) {
  return ALLOWED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function hasApprovedIdentity(user: { role?: string | null; identityVerificationStatus?: string | null; identityVerifiedAt?: string | null } | null) {
  if (!user) return false;
  if (user.role === 'SUPERUSER') return true;
  return Boolean(user.identityVerificationStatus === 'APPROVED' && user.identityVerifiedAt);
}

export default function IdentityOnboardingGuard() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isAuthenticated, isLoading, updateUser } = useAuthStore();
  const statusRequestInFlight = useRef(false);

  useEffect(() => {
    if (isLoading || !isAuthenticated || !user) return;
    if (user.role === 'SUPERUSER' || hasApprovedIdentity(user)) return;
    if (pathname === '/settings') {
      if (searchParams.get('tab') !== 'identity') router.replace(IDENTITY_ONBOARDING_PATH);
      return;
    }
    if (isAllowedOnboardingPath(pathname)) return;

    if (user.emailVerified === false) {
      const email = user.email ? `?sent=1&email=${encodeURIComponent(user.email)}` : '?sent=1';
      router.replace(`/auth/verify${email}`);
      return;
    }

    if (user.identityVerificationStatus) {
      router.replace(IDENTITY_ONBOARDING_PATH);
      return;
    }

    if (statusRequestInFlight.current) return;
    statusRequestInFlight.current = true;
    identityVerification
      .status()
      .then((response) => {
        const summaryUser = response.data.user;
        if (summaryUser) {
          updateUser({
            emailVerified: summaryUser.emailVerified,
            identityVerificationStatus: summaryUser.identityVerificationStatus,
            identityVerifiedAt: summaryUser.identityVerifiedAt ?? null,
            identityReviewRequiredAt: summaryUser.identityReviewRequiredAt ?? null,
          });
        }
        if (!response.data.canPassIdentityVerificationGate) {
          router.replace(IDENTITY_ONBOARDING_PATH);
        }
      })
      .catch(() => {
        router.replace(IDENTITY_ONBOARDING_PATH);
      })
      .finally(() => {
        statusRequestInFlight.current = false;
      });
  }, [isAuthenticated, isLoading, pathname, router, searchParams, updateUser, user]);

  return null;
}