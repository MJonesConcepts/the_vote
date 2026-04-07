'use client';

import { useEffect } from 'react';
import { ENABLE_PRESENCE } from '@/lib/flags';
import { useAuthStore } from '@/store/auth';
import { useAssociatesStore } from '@/store/associates';
import { usePresenceStore } from '@/store/presence';

export default function PresenceManager() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const userId = useAuthStore((s) => s.user?.id);
  const loadAssociatesForUser = useAssociatesStore((s) => s.loadForUser);

  useEffect(() => {
    if (!ENABLE_PRESENCE) return;

    if (!isAuthenticated || !userId) {
      usePresenceStore.getState().reset();
      useAssociatesStore.getState().clear();
      return;
    }

    let cancelled = false;

    const tick = async () => {
      try {
        // Keep retrying associates load until we have a non-empty map.
        const assoc = useAssociatesStore.getState();
        if (!assoc.isLoading && Object.keys(assoc.associateMap).length === 0) {
          void assoc.loadForUser(String(userId));
        }
        await usePresenceStore.getState().heartbeat();
        await usePresenceStore.getState().syncOnlineUsers();
      } catch {
        // Unknown state should render primary-colored dots.
        if (!cancelled) usePresenceStore.getState().reset();
      }
    };

    void loadAssociatesForUser(String(userId));
    void tick();

    const interval = window.setInterval(() => void tick(), 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [isAuthenticated, loadAssociatesForUser, userId]);

  return null;
}
