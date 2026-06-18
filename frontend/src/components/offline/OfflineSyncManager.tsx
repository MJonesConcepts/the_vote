'use client';

import { useEffect, useRef } from 'react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { flushQueue, getQueue } from '@/lib/offlineQueue';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'https://api-staging.iswi.co.za/api/v1';

export default function OfflineSyncManager() {
  const isOnline    = useOnlineStatus();
  const wasOffline  = useRef(false);

  useEffect(() => {
    if (!isOnline) {
      wasOffline.current = true;
      return;
    }

    if (!wasOffline.current) return; // was already online — nothing to flush
    wasOffline.current = false;

    // Back online — flush the queue
    getQueue().then(queue => {
      if (queue.length === 0) return;
      flushQueue(
        API_URL,
        (label) => console.info(`[Sync] queued action applied: ${label}`),
        (label) => console.warn(`[Sync] queued action failed: ${label}`),
      );
    });
  }, [isOnline]);

  return null; // no UI — runs silently in the background
}
