'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/store/auth';
import { notifications } from '@/lib/api';
import { NOTIFICATION_COUNT_EVENT, type NotificationCountDetail } from '@/lib/notificationEvents';

export function useUnreadNotifications() {
  const { isAuthenticated } = useAuthStore();
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!isAuthenticated) { setCount(0); return; }
    let cancelled = false;
    notifications.getFeed(1, 100)
      .then((res) => {
        if (!cancelled)
          setCount((res.data || []).filter((n) => !n.isRead).length);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isAuthenticated, pathname]);

  useEffect(() => {
    const onCountChange = (event: Event) => {
      const detail = (event as CustomEvent<NotificationCountDetail>).detail ?? {};
      if (typeof detail.count === 'number') {
        setCount(Math.max(0, detail.count));
        return;
      }
      if (typeof detail.delta === 'number') {
        setCount((prev) => Math.max(0, prev + detail.delta!));
      }
    };

    window.addEventListener(NOTIFICATION_COUNT_EVENT, onCountChange as EventListener);
    return () => window.removeEventListener(NOTIFICATION_COUNT_EVENT, onCountChange as EventListener);
  }, []);

  return count;
}
