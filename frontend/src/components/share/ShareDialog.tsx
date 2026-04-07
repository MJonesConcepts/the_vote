'use client';

import { useEffect, useMemo, useState } from 'react';
import { X, Send, Share2, Link as LinkIcon, Mail, MessageCircle, FileText } from 'lucide-react';
import { Button } from '@/components/ui';
import { posts, memos, users } from '@/lib/api';
import { showToast } from '@/lib/toast';
import { useAuthStore } from '@/store/auth';
import PrimerShareForm from '@/components/share/PrimerShareForm';

type ShareDialogProps = {
  open: boolean;
  onClose: () => void;
  itemTitle: string;
  itemUrl: string;
  enableExternal?: boolean;
  enableMemo?: boolean;
  enablePrimer?: boolean;
};

export default function ShareDialog({
  open,
  onClose,
  itemTitle,
  itemUrl,
  enableExternal = false,
  enableMemo = false,
  enablePrimer = false,
}: ShareDialogProps) {
  const { isAuthenticated } = useAuthStore();
  const [text, setText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [memoRecipient, setMemoRecipient] = useState('');
  const [memoText, setMemoText] = useState('');
  const [isSendingMemo, setIsSendingMemo] = useState(false);
  const [activeTab, setActiveTab] = useState<'platforms' | 'post' | 'memo' | 'primer'>(
    enableExternal ? 'platforms' : 'post'
  );

  const defaultTab = enableExternal ? 'platforms' : 'post';
  const tabs = [
    enableExternal ? { id: 'platforms' as const, label: 'Platforms' } : null,
    { id: 'post' as const, label: 'Post' },
    enableMemo ? { id: 'memo' as const, label: 'Memo' } : null,
    enablePrimer ? { id: 'primer' as const, label: 'Primer' } : null,
  ].filter(Boolean) as { id: 'platforms' | 'post' | 'memo' | 'primer'; label: string }[];

  useEffect(() => {
    if (!tabs.some((tab) => tab.id === activeTab)) {
      setActiveTab(defaultTab);
    }
  }, [activeTab, defaultTab, tabs]);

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
        : `::repost::${itemUrl}\n\n${trimmed}`.trim();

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

  const resolveRecipientId = async (input: string): Promise<string> => {
    const cleaned = input.trim().replace(/^@/, '');
    if (!cleaned) throw new Error('Recipient is required');

    try {
      const byUsername = await users.getByUsername(cleaned);
      if (byUsername?.data?.id) return byUsername.data.id;
    } catch {
      // ignore and try by id
    }

    try {
      const byId = await users.getById(cleaned);
      if (byId?.data?.id) return byId.data.id;
    } catch {
      // ignore
    }

    throw new Error('Recipient not found');
  };

  const handleMemoShare = async () => {
    if (!isAuthenticated) {
      showToast('Please login to share');
      return;
    }
    if (isSendingMemo) return;
    try {
      setIsSendingMemo(true);
      const recipientId = await resolveRecipientId(memoRecipient);
      const convo = await memos.startConversation(recipientId);
      const trimmed = memoText.trim();
      const content = `::repost::${itemUrl}\n\n${trimmed}`.trim();
      await memos.sendMemo(convo.data.conversationId, { content });
      showToast('Shared in memo');
      setMemoRecipient('');
      setMemoText('');
      onClose();
    } catch (err: any) {
      showToast(err?.message || 'Unable to send memo');
    } finally {
      setIsSendingMemo(false);
    }
  };

  const shareLinks = useMemo(() => {
    if (!enableExternal) return [];
    const encodedUrl = encodeURIComponent(itemUrl);
    const encodedText = encodeURIComponent(itemTitle);
    return [
      {
        label: 'X',
        href: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedText}`,
      },
      {
        label: 'Facebook',
        href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      },
      {
        label: 'LinkedIn',
        href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      },
      {
        label: 'Reddit',
        href: `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedText}`,
      },
      {
        label: 'WhatsApp',
        href: `https://wa.me/?text=${encodeURIComponent(`${itemTitle} ${itemUrl}`)}`,
      },
      {
        label: 'Telegram',
        href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
      },
      {
        label: 'Email',
        href: `mailto:?subject=${encodedText}&body=${encodeURIComponent(`${itemTitle}\n${itemUrl}`)}`,
      },
    ];
  }, [enableExternal, itemTitle, itemUrl]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(itemUrl);
      showToast('Link copied');
    } catch {
      showToast('Unable to copy link');
    }
  };

  const handleWebShare = async () => {
    if (typeof navigator === 'undefined' || !('share' in navigator)) return;
    try {
      await navigator.share({ title: itemTitle, url: itemUrl });
    } catch {
      // ignore
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-xl max-h-[90vh] flex flex-col">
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

        <div className="p-4 space-y-4 overflow-y-auto share-scroll">
          <div className="text-sm text-muted-foreground">Sharing:</div>
          <div className="rounded-xl border border-border bg-muted/30 px-3 py-2 text-sm">
            <div className="font-medium text-foreground">{itemTitle}</div>
            <div className="text-muted-foreground">Link hidden</div>
          </div>

          {tabs.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold ${
                    activeTab === tab.id
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted/40 text-muted-foreground hover:bg-muted'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {activeTab === 'platforms' && enableExternal && (
            <div className="space-y-2">
              <div className="text-xs uppercase text-muted-foreground">Share on</div>
              <div className="flex flex-wrap gap-2">
                {shareLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-full border border-border bg-muted/40 text-sm hover:bg-muted"
                  >
                    {link.label}
                  </a>
                ))}
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="px-3 py-1.5 rounded-full border border-border bg-muted/40 text-sm hover:bg-muted inline-flex items-center gap-1"
                >
                  <LinkIcon className="w-4 h-4" />
                  Copy
                </button>
                {'share' in navigator && (
                  <button
                    type="button"
                    onClick={handleWebShare}
                    className="px-3 py-1.5 rounded-full border border-border bg-muted/40 text-sm hover:bg-muted inline-flex items-center gap-1"
                  >
                    <Share2 className="w-4 h-4" />
                    Share…
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab === 'post' && (
            <div className="space-y-2">
              <div className="text-xs uppercase text-muted-foreground">Share as post</div>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Add a message..."
                className="w-full min-h-[120px] bg-input border border-border rounded-xl px-3 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
              />
            </div>
          )}

          {activeTab === 'memo' && enableMemo && (
            <div className="space-y-2">
              <div className="text-xs uppercase text-muted-foreground flex items-center gap-2">
                <MessageCircle className="w-4 h-4" />
                Share in a memo
              </div>
              <input
                value={memoRecipient}
                onChange={(e) => setMemoRecipient(e.target.value)}
                placeholder="Recipient username or ID"
                className="w-full bg-input border border-border rounded-xl px-3 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
              />
              <textarea
                value={memoText}
                onChange={(e) => setMemoText(e.target.value)}
                placeholder="Add a memo message..."
                className="w-full min-h-[80px] bg-input border border-border rounded-xl px-3 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={handleMemoShare}
                isLoading={isSendingMemo}
              >
                <Mail className="w-4 h-4 mr-2" />
                Send Memo
              </Button>
            </div>
          )}

          {activeTab === 'primer' && enablePrimer && (
            <div className="space-y-4">
              <div className="text-xs uppercase text-muted-foreground flex items-center gap-2">
                <FileText className="w-4 h-4" />
                Share in a primer
              </div>
              <PrimerShareForm initialMediaLink={itemUrl} onClose={onClose} />
            </div>
          )}
        </div>

        {activeTab === 'post' && (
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
        )}
      </div>
    </div>
  );
}
