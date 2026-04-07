import React from 'react';

export type AppTheme = 'light' | 'dark';

const STORAGE_KEY = 'appTheme';

export function getStoredTheme(): AppTheme {
  if (typeof window === 'undefined') return 'light';
  const raw = window.localStorage.getItem(STORAGE_KEY);
  return raw === 'dark' ? 'dark' : 'light';
}

export function setStoredTheme(theme: AppTheme) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, theme);
  window.dispatchEvent(new Event('app-theme-change'));
}

export function applyAppTheme(theme: AppTheme, options?: { disable?: boolean }) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (options?.disable) {
    root.classList.remove('dark', 'app-dark');
    return;
  }
  if (theme === 'dark') {
    root.classList.add('dark', 'app-dark');
  } else {
    root.classList.remove('dark', 'app-dark');
  }
}

export function useAppTheme() {
  const [theme, setTheme] = React.useState<AppTheme>('light');

  React.useEffect(() => {
    const update = () => setTheme(getStoredTheme());
    update();
    window.addEventListener('app-theme-change', update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener('app-theme-change', update);
      window.removeEventListener('storage', update);
    };
  }, []);

  const toggle = React.useCallback(() => {
    const next: AppTheme = theme === 'dark' ? 'light' : 'dark';
    setStoredTheme(next);
    applyAppTheme(next);
    setTheme(next);
  }, [theme]);

  return { theme, toggle };
}
