'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

import { auth, identityVerification, type AuthOnboardingPolicy } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

const IDENTITY_ONBOARDING_PATH = '/identity-verification';
const ALLOWED_PREFIXES = [
  '/auth',
  '/identity-verification',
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
  const { user, isAuthenticated, isLoading, updateUser } = useAuthStore();
  const statusRequestInFlight = useRef(false);
  const [policy, setPolicy] = useState<AuthOnboardingPolicy | null>(null);
  useEffect(() => {
    let cancelled = false;
    auth.onboardingPolicy()
      .then((response) => {
        if (!cancelled) setPolicy(response.data);
      })
      .catch(() => {
        if (!cancelled) {
          setPolicy({
            mode: 'IDENTITY_REVIEW',
            grandfatherExistingAuthorizedUsers: false,
            legacyAuthorizedBefore: null,
            requiresIdentityReview: true,
            requiresZkid: false,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isLoading || !isAuthenticated || !user || !policy) return;
    if (!policy.requiresIdentityReview) return;
    if (user.role === 'SUPERUSER' || hasApprovedIdentity(user)) return;
    if (user.identityVerificationStatus === 'PENDING') return;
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
  }, [isAuthenticated, isLoading, pathname, policy, router, updateUser, user]);

  return null;
}