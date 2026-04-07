'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { MoreHorizontal, BarChart2, Pencil } from 'lucide-react';

type Props = {
  adPostId: string;
  isAuthor?: boolean;
};

export default function AdPostActionsMenu({ adPostId, isAuthor = false }: Props) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current) return;
      if (!ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleAnalytics = () => {
    setOpen(false);
    router.push(`/settings?tab=ads&ad=${encodeURIComponent(adPostId)}`);
  };

  const handleEdit = () => {
    setOpen(false);
    router.push(`/create?type=adpost&edit=${encodeURIComponent(adPostId)}`);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label="Ad post actions"
        className="h-8 w-8 p-0 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition"
      >
        <MoreHorizontal className="h-5 w-5" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-9 z-50 w-48 overflow-hidden rounded-xl border border-border bg-card shadow-lg"
        >
          {isAuthor && (
            <button
              type="button"
              role="menuitem"
              onClick={handleEdit}
              className="w-full px-3 py-2 text-left text-sm hover:bg-muted flex items-center gap-2"
            >
              <Pencil className="h-4 w-4" />
              Edit
            </button>
          )}
          {isAuthor && (
            <button
              type="button"
              role="menuitem"
              onClick={handleAnalytics}
              className="w-full px-3 py-2 text-left text-sm hover:bg-muted flex items-center gap-2"
            >
              <BarChart2 className="h-4 w-4" />
              View analytics
            </button>
          )}
        </div>
      )}
    </div>
  );
}
