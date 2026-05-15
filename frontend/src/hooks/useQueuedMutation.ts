'use client';

import { useCallback } from 'react';
import { useOnlineStatus } from './useOnlineStatus';
import { enqueue } from '@/lib/offlineQueue';
import { ApiError } from '@/lib/api';

interface QueueSpec {
  label:    string;
  endpoint: string;
  method:   string;
  body?:    Record<string, unknown>;
}

/**
 * Wraps a civic action with offline queue support.
 * - Online: execute immediately
 * - Offline: queue to IndexedDB, return optimistic result
 */
export function useQueuedMutation<T>(
  action: () => Promise<T>,
  queueSpec: QueueSpec
) {
  const isOnline = useOnlineStatus();

  return useCallback(async (): Promise<T | null> => {
    if (!isOnline) {
      await enqueue({
        label:    queueSpec.label,
        endpoint: queueSpec.endpoint,
        method:   queueSpec.method,
        body:     queueSpec.body ? JSON.stringify(queueSpec.body) : undefined,
      });
      return null; // caller handles optimistic UI
    }

    try {
      return await action();
    } catch (err) {
      // Network error while nominally online — queue it
      if (err instanceof ApiError && err.status === 0) {
        await enqueue({
          label:    queueSpec.label,
          endpoint: queueSpec.endpoint,
          method:   queueSpec.method,
          body:     queueSpec.body ? JSON.stringify(queueSpec.body) : undefined,
        });
        return null;
      }
      throw err; // re-throw non-network errors
    }
  }, [isOnline, action, queueSpec]);
}
