'use client';

import { useAppTheme } from '@/lib/appTheme';

export default function ThemeToggleInline({ className }: { className?: string }) {
  const { theme, toggle } = useAppTheme();
  const label = theme === 'dark' ? 'Light' : 'Dark';

  return (
    <div className={className}>
      <span className="font-medium text-sm text-[#30AD08]">Theme:</span>
      <button
        type="button"
        onClick={toggle}
        className="block font-medium text-foreground text-sm hover:text-[#30AD08] transition-colors"
      >
        {label}
      </button>
    </div>
  );
}
