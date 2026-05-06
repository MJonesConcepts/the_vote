'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { MoreHorizontal, Pencil, EyeOff, Archive, Trash2, Share2, Flag } from 'lucide-react';
import { posts, primers, drafts, reports, type Post, type Primer, type Draft } from '@/lib/api';
import { showToast } from '@/lib/toast';

type Props = {
  itemId: string;
  kind?: 'post' | 'primer' | 'draft';
  isAuthor?: boolean;

  onHide?: () => void;
  onEdit?: () => void;
  onArchived?: (updated: Post | Primer | Draft) => void;
  onDeleted?: () => void;
  onShare?: () => void;
  contentType?: 'post' | 'primer' | 'draft';
  reportedUserId?: string;
};

export default function PostActionsMenu({
  itemId,
  kind = 'post',
  isAuthor = false,
  onHide,
  onEdit,
  onArchived,
  onDeleted,
  onShare,
  contentType,
  reportedUserId,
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
    if (!itemId) return;
    close();
    if (onEdit) {
      onEdit();
      return;
    }
    router.push(`/create?type=${encodeURIComponent(kind)}&edit=${encodeURIComponent(itemId)}`);
  };

  const handleHide = () => {
    close();
    onHide?.();
  };

  const handleArchive = async () => {
    if (!isAuthor || busy || !itemId) return;
    setBusy('archive');
    try {
      const res =
        kind === 'post'
          ? await posts.archive(itemId)
          : kind === 'primer'
            ? await primers.archive(itemId)
            : await drafts.archive(itemId);
      onArchived?.(res.data as Post | Primer | Draft);
      close();
    } catch (e: any) {
      console.error('Archive failed:', e);
      alert(e?.message ?? 'Archive failed');
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async () => {
    if (!isAuthor || busy || !itemId) return;
    const label = kind === 'post' ? 'post' : kind === 'primer' ? 'primer' : 'draft';
    const ok = confirm(`Delete this ${label}? This cannot be undone.`);
    if (!ok) return;

    setBusy('delete');
    try {
      if (kind === 'post') await posts.delete(itemId);
      else if (kind === 'primer') await primers.delete(itemId);
      else await drafts.delete(itemId);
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

  const handleReport = async () => {
    close();
    try {
      await reports.create({
        contentType: contentType ?? (kind as any),
        contentId: itemId,
        ...(reportedUserId ? { reportedUserId } : {}),
        reason: 'SPAM',
      });
      showToast('Content reported');
    } catch {
      showToast('Report submitted');
    }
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
              <div className="h-px bg-border" />
            </>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={handleHide}
            className="w-full px-3 py-2 text-left text-sm hover:bg-muted flex items-center gap-2"
          >
            <EyeOff className="h-4 w-4" />
            Hide
          </button>

          {!isAuthor && (
            <button
              type="button"
              role="menuitem"
              onClick={handleReport}
              className="w-full px-3 py-2 text-left text-sm hover:bg-muted flex items-center gap-2 text-muted-foreground"
            >
              <Flag className="h-4 w-4" />
              Report
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={handleShare}
            className="w-full px-3 py-2 text-left text-sm hover:bg-muted flex items-center gap-2"
          >
            <Share2 className="h-4 w-4" />
            Share
          </button>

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
