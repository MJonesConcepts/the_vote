'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { setTokens } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

export default function OAuthCallbackPage() {
  const router = useRouter();
  const { checkAuth } = useAuthStore();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const accessToken = params.get('accessToken');
    const refreshToken = params.get('refreshToken');
    const error = params.get('error');

    if (error || !accessToken || !refreshToken) {
      router.replace('/auth/login?error=oauth');
      return;
    }

    setTokens(accessToken, refreshToken);
    checkAuth().then(() => router.replace('/feed'));
  }, [checkAuth, router]);

  return (
    <div className="h-[100dvh] flex items-center justify-center">
      <div className="h-10 w-10 rounded-full border-2 border-primary border-t-transparent animate-spin" />
    </div>
  );
}
