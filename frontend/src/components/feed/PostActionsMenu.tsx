'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { MoreHorizontal, Pencil, EyeOff, Archive, Pin, Trash2, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { posts, type Post } from '@/lib/api';

type Props = {
  postId: string;
  isAuthor?: boolean;

  // ✅ parent callbacks (these fix “stale state”)
  onHide?: () => void;
  onArchived?: (updated: Post) => void;
  onPinned?: () => void; // (UI only unless you add endpoint)
  onDeleted?: () => void;
  onShare?: () => void;
};

export default function PostActionsMenu({
  postId,
  isAuthor = false,
  onHide,
  onArchived,
  onPinned,
  onDeleted,
  onShare,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState<null | 'archive' | 'delete'>(null);
  const ref = React.useRef<HTMLDivElement | null>(null);

  // close on outside click + esc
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

  const close = () => setOpen(false);

  const handleEdit = () => {
    close();
    router.push(`/posts/${encodeURIComponent(postId)}/edit`);
  };

  const handleHide = () => {
    close();
    onHide?.();
  };

  const handleArchive = async () => {
    if (!isAuthor || busy) return;
    setBusy('archive');
    try {
      // ✅ archive = visibility ARCHIVED (your backend uses visibility strings)
      const res = await posts.update(postId, { visibility: 'ARCHIVED' });
      onArchived?.(res.data);
      close();
    } catch (e: any) {
      console.error('Archive failed:', e);
      alert(e?.message ?? 'Archive failed');
    } finally {
      setBusy(null);
    }
  };

  const handlePin = () => {
    // UI-only unless you add a backend endpoint
    close();
    onPinned?.();
  };

  const handleDelete = async () => {
    if (!isAuthor || busy) return;
    const ok = confirm('Delete this post? This cannot be undone.');
    if (!ok) return;

    setBusy('delete');
    try {
      await posts.delete(postId);
      onDeleted?.();
      close();
    } catch (e: any) {
      console.error('Delete failed:', e);
      alert(e?.message ?? 'Delete failed');
    } finally {
      setBusy(null);
    }
  };

  const handleShare = () => {
    close();
    onShare?.();
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        disabled={busy !== null}
        aria-label="Post actions"
        className="h-8 w-8 p-0 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition"
      >
        <MoreHorizontal className="h-5 w-5" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-9 z-50 w-48 overflow-hidden rounded-xl border border-border bg-card shadow-lg"
        >
          {/* Author-only actions */}
          {isAuthor && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={handleEdit}
                className="w-full px-3 py-2 text-left text-sm hover:bg-muted flex items-center gap-2"
              >
                <Pencil className="h-4 w-4" />
                Edit
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={handleArchive}
                className="w-full px-3 py-2 text-left text-sm hover:bg-muted flex items-center gap-2"
                disabled={busy === 'archive'}
              >
                <Archive className="h-4 w-4" />
                {busy === 'archive' ? 'Archiving…' : 'Archive'}
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={handlePin}
                className="w-full px-3 py-2 text-left text-sm hover:bg-muted flex items-center gap-2"
              >
                <Pin className="h-4 w-4" />
                Pin
              </button>

              <div className="h-px bg-border" />
            </>
          )}

          {/* Everyone can hide locally */}
          <button
            type="button"
            role="menuitem"
            onClick={handleHide}
            className="w-full px-3 py-2 text-left text-sm hover:bg-muted flex items-center gap-2"
          >
            <EyeOff className="h-4 w-4" />
            Hide
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={handleShare}
            className="w-full px-3 py-2 text-left text-sm hover:bg-muted flex items-center gap-2"
          >
            <Share2 className="h-4 w-4" />
            Share
          </button>

          {/* Delete author-only */}
          {isAuthor && (
            <>
              <div className="h-px bg-border" />
              <button
                type="button"
                role="menuitem"
                onClick={handleDelete}
                className="w-full px-3 py-2 text-left text-sm hover:bg-destructive/10 text-destructive flex items-center gap-2"
                disabled={busy === 'delete'}
              >
                <Trash2 className="h-4 w-4" />
                {busy === 'delete' ? 'Deleting…' : 'Delete'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
