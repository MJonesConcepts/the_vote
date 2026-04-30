'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/store/auth';
import { notifications } from '@/lib/api';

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

  return count;
}
