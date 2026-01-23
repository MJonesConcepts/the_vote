'use client';

import { useState } from 'react';
import { X, Send } from 'lucide-react';
import { Button } from '@/components/ui';
import { posts } from '@/lib/api';
import { showToast } from '@/lib/toast';
import { useAuthStore } from '@/store/auth';

type ShareDialogProps = {
  open: boolean;
  onClose: () => void;
  itemTitle: string;
  itemUrl: string;
};

export default function ShareDialog({ open, onClose, itemTitle, itemUrl }: ShareDialogProps) {
  const { isAuthenticated } = useAuthStore();
  const [text, setText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (mode: 'share' | 'repost') => {
    if (!isAuthenticated) {
      showToast('Please login to share');
      return;
    }

    if (isSubmitting) return;
    setIsSubmitting(true);

    const trimmed = text.trim();
    const content =
      mode === 'repost'
        ? `::repost::${itemUrl}\n\n${trimmed}`.trim()
        : trimmed
          ? `${trimmed}\n\nShare: ${itemUrl}`
          : `Share: ${itemUrl}`;

    try {
      await posts.create({ content });
      showToast(mode === 'repost' ? 'Reposted' : 'Shared');
      setText('');
      onClose();
    } catch {
      showToast('Unable to share right now');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="font-semibold text-foreground">Share</div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="text-sm text-muted-foreground">Sharing:</div>
          <div className="rounded-xl border border-border bg-muted/30 px-3 py-2 text-sm">
            <div className="font-medium text-foreground">{itemTitle}</div>
            <div className="text-muted-foreground break-all">{itemUrl}</div>
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Add a message..."
            className="w-full min-h-[120px] bg-input border border-border rounded-xl px-3 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
          />
        </div>

        <div className="flex gap-2 px-4 py-3 border-t border-border">
          <Button
            type="button"
            variant="secondary"
            className="flex-1"
            onClick={() => handleSubmit('share')}
            isLoading={isSubmitting}
          >
            <Send className="w-4 h-4 mr-2" />
            Share as Post
          </Button>
          <Button
            type="button"
            className="flex-1"
            onClick={() => handleSubmit('repost')}
            isLoading={isSubmitting}
          >
            Repost
          </Button>
        </div>
      </div>
    </div>
  );
}
