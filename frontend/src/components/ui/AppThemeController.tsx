'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { applyAppTheme, getStoredTheme } from '@/lib/appTheme';

export default function AppThemeController() {
  const pathname = usePathname();

  useEffect(() => {
    const apply = () => {
      const isFloor = pathname.startsWith('/the-floor');
      if (isFloor) {
        applyAppTheme('light', { disable: true });
        return;
      }
      applyAppTheme(getStoredTheme());
    };

    apply();
    window.addEventListener('app-theme-change', apply);
    window.addEventListener('storage', apply);

    return () => {
      window.removeEventListener('app-theme-change', apply);
      window.removeEventListener('storage', apply);
    };
  }, [pathname]);

  return null;
}
