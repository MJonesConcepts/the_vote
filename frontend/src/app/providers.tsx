// app/providers.tsx
'use client';

import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth';
import AppThemeController from '@/components/ui/AppThemeController';
import IdentityOnboardingGuard from '@/components/auth/IdentityOnboardingGuard';
import { idbPersister, CACHE_MAX_AGE } from '@/lib/queryPersist';
import { clearLegacyApiCache, clearNativeDeliveryCaches, updateActiveServiceWorker } from '@/lib/clearLegacyApiCache';

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const router = useRouter();

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime:           60 * 1000,  // fresh for 1 minute
            gcTime:              CACHE_MAX_AGE, // keep unused data for 24h (enables offline reads)
            refetchOnWindowFocus: false,
            retry:               1,
          },
        },
      })
  );

  useEffect(() => {
    void updateActiveServiceWorker();
    void clearLegacyApiCache();
    void clearNativeDeliveryCaches();
    void checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    const wd = (window as any).iswiDesktop;
    if (!wd?.onNavigate) return;
    wd.onNavigate((path: string) => router.push(path));
  }, [router]);

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister:  idbPersister,
        maxAge:     CACHE_MAX_AGE,
        // Don't persist mutation state — only query cache
        dehydrateOptions: {
          shouldDehydrateQuery: (query) =>
            query.state.status === 'success' &&
            // Skip auth and notification queries — too time-sensitive or sensitive
            !String(query.queryKey[0]).startsWith('auth') &&
            !String(query.queryKey[0]).startsWith('notification'),
        },
      }}
    >
      <AppThemeController />
      <IdentityOnboardingGuard />
      {children}
    </PersistQueryClientProvider>
  );
}
