'use client';

import * as React from 'react';
import { MoreHorizontal, Share2 } from 'lucide-react';

type Props = {
  onShare?: () => void;
};

export default function VideoActionsMenu({ onShare }: Props) {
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

  const handleShare = () => {
    setOpen(false);
    onShare?.();
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setOpen((v) => !v);
        }}
        aria-label="Video actions"
        className="h-8 w-8 p-0 rounded-lg flex items-center justify-center text-emerald-200/70 hover:bg-emerald-900/50 hover:text-emerald-50 transition"
      >
        <MoreHorizontal className="h-5 w-5" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-9 z-50 w-40 overflow-hidden rounded-xl border border-emerald-900/60 bg-[#0f1a17] shadow-lg"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            onClick={handleShare}
            className="w-full px-3 py-2 text-left text-sm hover:bg-emerald-900/40 flex items-center gap-2"
          >
            <Share2 className="h-4 w-4" />
            Share
          </button>
        </div>
      )}
    </div>
  );
}
