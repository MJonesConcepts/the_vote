'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import clsx from 'clsx';
import {
  ThumbsUp,
  ThumbsDown,
  MessageCircle,
  Lightbulb,
  Share2,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

import { Avatar, Card } from '@/components/ui';
import ImageGroup from '@/components/media/ImageGroup';
import { drafts, type Draft, API_URL } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { useRouter } from 'next/navigation';
import ShareDialog from '@/components/share/ShareDialog';
import ExpandableText from '@/components/text/ExpandableText';
import PostActionsMenu from '@/components/feed/PostActionsMenu';

interface DraftCardProps {
  draft: Draft;
  onUpdate?: (draft: Draft) => void;
  onRemove?: () => void;
}

export function DraftCard({ draft, onUpdate, onRemove }: DraftCardProps) {
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();

  const [isYaying, setIsYaying] = useState(false);
  const [isNaying, setIsNaying] = useState(false);
  const [localDraft, setLocalDraft] = useState<Draft>(draft);
  const [showConvertedBanner, setShowConvertedBanner] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isInView, setIsInView] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);
  const [isRemoved, setIsRemoved] = useState(false);
  const mediaContainerRef = useRef<HTMLDivElement | null>(null);
  const mediaRef = useRef<HTMLMediaElement | null>(null);

  // Sync from parent only when not actively interacting. Feed re-renders can
  // deliver stale props before the server has returned fresh reaction counts.
  useEffect(() => {
    if (isYaying || isNaying) return;

    setLocalDraft((current) => {
      const currentId = normalizeId((current as any)?._id) || normalizeId((current as any)?.id);
      const incomingId = normalizeId((draft as any)?._id) || normalizeId((draft as any)?.id);
      if (
        currentId === incomingId &&
        ((current.hasYayed && !draft.hasYayed) || (current.hasNayed && !draft.hasNayed))
      ) {
        return current;
      }
      return draft;
    });
  }, [draft, isYaying, isNaying]);

  const normalizeId = (value: any): string => {
    if (!value) return '';
    if (typeof value === 'string') {
      const raw = value.trim();
      const oid = raw.match(/[a-f0-9]{24}/i)?.[0];
      return oid || raw;
    }
    if (typeof value === 'number') return String(value);
    if (typeof value === 'object') {
      if (typeof value.$oid === 'string') return value.$oid.match(/[a-f0-9]{24}/i)?.[0] || value.$oid.trim();
      if (typeof value.id === 'string') return value.id.match(/[a-f0-9]{24}/i)?.[0] || value.id.trim();
      if (typeof value._id === 'string') return value._id.match(/[a-f0-9]{24}/i)?.[0] || value._id.trim();
    }
    return '';
  };

  const draftId = normalizeId((localDraft as any)?._id) || normalizeId((localDraft as any)?.id);

  const safeNum = (n: unknown) => (Number.isFinite(Number(n)) ? Number(n) : 0);
  const clamp0 = (n: number) => (n < 0 ? 0 : n);

  // prevent setTimeout navigation after unmount
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      if (mountedRef.current) setToast(null);
    }, 3000);
  };

  const requireAuth = (msg: string) => {
    showToast(msg);
    window.setTimeout(() => {
      if (mountedRef.current) router.push('/auth/login');
    }, 1200);
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof window === 'undefined') return;
    setShareOpen(true);
  };

  const yaysToConvert = localDraft.yayThreshold ?? 10;

  const yayCount = safeNum(localDraft.yayCount);
  const nayCount = safeNum(localDraft.nayCount);
  const progress = Math.min((yayCount / yaysToConvert) * 100, 100);

  // ✅ Safe createdAt formatting (prevents RangeError)
  const timeAgo = useMemo(() => {
    const raw = (localDraft as any)?.createdAt;
    if (!raw) return 'just now';
    const d = new Date(String(raw));
    if (Number.isNaN(d.getTime())) return 'just now';
    return formatDistanceToNow(d, { addSuffix: true });
  }, [localDraft]);

  const stripUrls = (input?: string | null) => {
    if (!input) return '';
    const urlRegex = /https?:\/\/\S+/gi;
    return input.replace(urlRegex, '').replace(/\s{2,}/g, ' ').trim();
  };

  const stripUrlsFromContent = (content?: string | null) => {
    if (!content) return '';
    try {
      const parsed = JSON.parse(content);
      if (parsed?.type === 'richtext') {
        const html =
          typeof parsed.html === 'string' ? parsed.html.replace(/https?:\/\/\S+/gi, '') : '';
        const text = typeof parsed.text === 'string' ? stripUrls(parsed.text) : '';
        return JSON.stringify({ ...parsed, html, text });
      }
    } catch {
      // ignore
    }
    return stripUrls(content);
  };

  const displayContent = stripUrlsFromContent(localDraft.content ?? '');
  const draftStatus = (localDraft as any)?.status as string | undefined;
  const isArchived = Boolean((localDraft as any)?.isArchived);
  const showArchived = isArchived || draftStatus === 'ARCHIVED';
  const showConverted = draftStatus === 'CONVERTED';

  const handleYay = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!isAuthenticated) return requireAuth('Please login to yay drafts');
    if (!draftId) return showToast('Draft unavailable');
    if (isYaying) return;

    setIsYaying(true);

    const wasYayed = !!localDraft.hasYayed;
    const wasNayed = !!localDraft.hasNayed;

    // optimistic update snapshot
    let nextSnapshot: Draft | null = null;

    setLocalDraft((p) => {
      const yay = safeNum(p.yayCount);
      const nay = safeNum(p.nayCount);

      const next: Draft = {
        ...p,
        hasYayed: !wasYayed,
        hasNayed: false,
        yayCount: wasYayed ? clamp0(yay - 1) : yay + 1,
        nayCount: wasNayed ? clamp0(nay - 1) : nay,
      };

      nextSnapshot = next;
      return next;
    });

    try {
      if (wasYayed) {
        await drafts.removeYay(draftId);
      } else {
        const res = await drafts.yay(draftId);
        const serverYayed = res?.data?.yayed;
        const rawServerYayCount = res?.data?.yayCount;
        const hasServerYayCount = typeof rawServerYayCount === 'number' && Number.isFinite(rawServerYayCount);
        const serverYayCount = hasServerYayCount ? rawServerYayCount : undefined;

        const converted = !!res?.data?.converted;
        const propositionId = res?.data?.propositionId;

        if (converted && propositionId) {
          setShowConvertedBanner(true);
          window.setTimeout(() => {
            if (mountedRef.current) router.push(`/propositions/${propositionId}`);
          }, 1200);
        }

        if (typeof serverYayed === 'boolean' || typeof serverYayCount === 'number') {
          setLocalDraft((p) => {
            const next = {
              ...p,
              hasYayed: typeof serverYayed === 'boolean' ? serverYayed : p.hasYayed,
              yayCount: typeof serverYayCount === 'number' ? serverYayCount : p.yayCount,
            };
            nextSnapshot = next;
            return next;
          });
        }
      }

      if (nextSnapshot) onUpdate?.(nextSnapshot);
    } catch (error: any) {
      // revert to previous state
      setLocalDraft((p) => {
        const yay = safeNum(p.yayCount);
        const nay = safeNum(p.nayCount);

        return {
          ...p,
          hasYayed: wasYayed,
          hasNayed: wasNayed,
          // revert yayCount back
          yayCount: wasYayed ? yay + 1 : clamp0(yay - 1),
          // revert nayCount back only if it was decremented during yay
          nayCount: wasNayed ? nay + 1 : nay,
        };
      });

      showToast(error?.message || 'Failed to yay');
    } finally {
      setIsYaying(false);
    }
  };

  const handleNay = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!isAuthenticated) return requireAuth('Please login to nay drafts');
    if (!draftId) return showToast('Draft unavailable');
    if (isNaying) return;

    setIsNaying(true);

    const wasYayed = !!localDraft.hasYayed;
    const wasNayed = !!localDraft.hasNayed;

    let nextSnapshot: Draft | null = null;

    setLocalDraft((p) => {
      const yay = safeNum(p.yayCount);
      const nay = safeNum(p.nayCount);

      const next: Draft = {
        ...p,
        hasNayed: !wasNayed,
        hasYayed: false,
        nayCount: wasNayed ? clamp0(nay - 1) : nay + 1,
        yayCount: wasYayed ? clamp0(yay - 1) : yay,
      };

      nextSnapshot = next;
      return next;
    });

    try {
      if (wasNayed) await drafts.removeNay(draftId);
      else await drafts.nay(draftId);

      if (nextSnapshot) onUpdate?.(nextSnapshot);
    } catch (error: any) {
      setLocalDraft((p) => {
        const yay = safeNum(p.yayCount);
        const nay = safeNum(p.nayCount);

        return {
          ...p,
          hasYayed: wasYayed,
          hasNayed: wasNayed,
          // revert yayCount back only if it was decremented during nay
          yayCount: wasYayed ? yay + 1 : yay,
          // revert nayCount back
          nayCount: wasNayed ? nay + 1 : clamp0(nay - 1),
        };
      });

      showToast(error?.message || 'Failed to nay');
    } finally {
      setIsNaying(false);
    }
  };

  const mediaUrls = localDraft.mediaUrls ?? [];
  const mediaTypes = localDraft.mediaTypes ?? [];
  const contentUrl =
    typeof localDraft.content === 'string'
      ? (localDraft.content.match(/https?:\/\/[^\s]+/i)?.[0] ?? null)
      : null;
  const firstMedia = mediaUrls[0] ?? contentUrl ?? null;
  const firstMediaType = mediaTypes[0] ?? (contentUrl ? 'link' : undefined);
  const apiOrigin = API_URL.replace(/\/api\/v1$/, '');
  const mediaSrc = firstMedia
    ? firstMedia.startsWith('http') || firstMedia.startsWith('data:')
      ? firstMedia
      : `${apiOrigin}${firstMedia.startsWith('/') ? '' : '/'}${firstMedia}`
    : null;

  const inferType = (url: string | null) => {
    if (!url) return '';
    const lower = url.toLowerCase();
    if (lower.startsWith('data:')) return lower.slice(5, lower.indexOf(';'));
    if (lower.endsWith('.mp4') || lower.endsWith('.webm') || lower.endsWith('.mov')) return 'video';
    if (lower.endsWith('.mp3') || lower.endsWith('.wav') || lower.endsWith('.ogg')) return 'audio';
    return '';
  };

  const resolvedMediaType = firstMediaType || inferType(mediaSrc);
  const isVideo = resolvedMediaType.startsWith('video') || resolvedMediaType === 'video';
  const isAudio = resolvedMediaType.startsWith('audio') || resolvedMediaType === 'audio';
  const isLink = firstMediaType === 'link';

  const getEmbed = (url: string | null) => {
    if (!url) return null;
    try {
      const u = new URL(url);
      const host = u.hostname.replace(/^www\./, '').toLowerCase();

      if (host === 'youtu.be' || host.includes('youtube.com')) {
        let videoId = '';
        if (host === 'youtu.be') {
          videoId = u.pathname.replace('/', '');
        } else if (u.pathname.startsWith('/embed/')) {
          videoId = u.pathname.split('/embed/')[1] || '';
        } else if (u.pathname.startsWith('/shorts/')) {
          videoId = u.pathname.split('/shorts/')[1] || '';
        } else {
          videoId = u.searchParams.get('v') || '';
        }
        if (!videoId) return null;
        return {
          provider: 'youtube',
          src: `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&playsinline=1`,
        };
      }

      if (host.includes('facebook.com') || host === 'fb.watch') {
        return {
          provider: 'facebook',
          src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&width=560`,
        };
      }

      return null;
    } catch {
      return null;
    }
  };

  const embed = getEmbed(mediaSrc);
  const embedSrc = embed ? (isInView ? embed.src : 'about:blank') : null;

  const resolvedMediaEntries = mediaUrls.map((raw, idx) => {
    const src =
      raw.startsWith('http') || raw.startsWith('data:')
        ? raw
        : `${apiOrigin}${raw.startsWith('/') ? '' : '/'}${raw}`;
    const type = mediaTypes[idx] || inferType(src);
    return { src, type };
  });
  const imageItems = resolvedMediaEntries
    .filter((item) => String(item.type).startsWith('image'))
    .map((item) => ({ src: item.src }));
  const hasImageGroup = imageItems.length > 1;

  useEffect(() => {
    const container = mediaContainerRef.current;
    if (!container) return;

    const getScrollParent = (el: HTMLElement | null): HTMLElement | null => {
      let node = el?.parentElement ?? null;
      while (node) {
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') {
          return node;
        }
        node = node.parentElement;
      }
      return null;
    };

    const root = getScrollParent(container);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsInView(entry.isIntersecting);
        if (!entry.isIntersecting) {
          if (mediaRef.current) mediaRef.current.muted = true;
        }
      },
      { root, threshold: 0.2 }
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, [mediaSrc, isVideo, isAudio]);

  if (showConvertedBanner) {
    return (
      <Card className="animate-scale-in bg-gradient-to-r from-primary/20 to-accent/20 border-primary/50 p-6">
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <Sparkles className="w-12 h-12 text-primary mb-4 animate-pulse" />
          <h3 className="text-xl font-bold text-primary mb-2">Draft Converted!</h3>
          <p className="text-muted-foreground">
            This draft has reached {yaysToConvert} yays and is now a proposition!
          </p>
          <p className="text-muted-foreground text-sm mt-2">Redirecting to vote...</p>
        </div>
      </Card>
    );
  }

  // ✅ Anonymous should NOT link to a profile
  const authorHref = localDraft.isAnonymous
    ? null
    : `/profile/${localDraft.author?.username || 'anonymous'}`;
  const isAuthor = !!(user?.id && localDraft.author?.id && user.id === localDraft.author.id);

  if (isRemoved) return null;

  return (
    <Card className="animate-fade-in relative overflow-hidden p-4">
      {toast && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-foreground text-background rounded-lg shadow-lg text-sm animate-fade-in">
          {toast}
        </div>
      )}

      <div className="absolute top-0 left-0 right-0 h-1 bg-[#DBFFE7]">
        <div
          className="h-full transition-all duration-500"
          style={{
            width: `${progress}%`,
            background: 'linear-gradient(90deg, #DBFFE7 0%, #309113 100%)',
          }}
        />
      </div>

      <div className="flex flex-col gap-3 mb-4 pt-2 sm:flex-row sm:items-start sm:justify-between">
        {authorHref ? (
          <Link href={authorHref} className="flex min-w-0 items-start gap-3">
            <span className="shrink-0">
              <Avatar
                userId={localDraft.author?.id ?? null}
                src={localDraft.author?.avatar}
                name={localDraft.author?.displayName || 'User'}
                size="md"
              />
            </span>
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate font-semibold text-foreground hover:underline">
                  {localDraft.author?.displayName || 'User'}
                </span>
                {localDraft.author?.isVerified && <span className="shrink-0 text-primary">✓</span>}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground">
                <span className="truncate">@{localDraft.author?.username}</span>
                <span>·</span>
                <span>{timeAgo}</span>
              </div>
            </div>
          </Link>
        ) : (
          <div className="flex min-w-0 items-start gap-3 cursor-default">
            <span className="shrink-0">
              <Avatar src={null} name="Anonymous" size="md" />
            </span>
            <div className="min-w-0">
              <div className="font-semibold text-foreground">Anonymous</div>
              <div className="text-sm text-muted-foreground">{timeAgo}</div>
            </div>
          </div>
        )}

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
          <span className="badge badge-draft flex items-center gap-1">
            <Lightbulb className="w-3 h-3" />
            Draft
          </span>
          {showConverted && (
            <span className="badge bg-muted text-muted-foreground">Converted</span>
          )}
          {showArchived && !showConverted && (
            <span className="badge bg-muted text-muted-foreground">Archived</span>
          )}
          <PostActionsMenu
            itemId={draftId}
            kind="draft"
            isAuthor={isAuthor}
            onEdit={() => router.push(`/create?type=draft&edit=${encodeURIComponent(draftId)}`)}
            onHide={() => {
              setIsRemoved(true);
              onRemove?.();
            }}
            onArchived={(updated) => {
              setLocalDraft(updated as Draft);
              setIsRemoved(true);
              onUpdate?.(updated as Draft);
              onRemove?.();
            }}
            onDeleted={() => {
              setIsRemoved(true);
              onRemove?.();
            }}
            onShare={() => setShareOpen(true)}
          />
        </div>
      </div>

      <Link href={`/drafts/${draftId}`}>
        <h3 className="text-lg font-semibold text-foreground mb-2 hover:text-primary transition-colors">
          {localDraft.title}
        </h3>
          <p className="text-muted-foreground mb-4">
            <ExpandableText text={displayContent} />
          </p>
      </Link>

        {mediaSrc && (
          <div ref={mediaContainerRef} className="mb-4 rounded-xl overflow-hidden">
            {hasImageGroup ? (
              <ImageGroup images={imageItems} />
            ) : embed ? (
              <div className="w-full max-h-[350px] bg-[#040b08] flex items-center justify-center">
                <iframe
                  src={embedSrc ?? ''}
                  className="w-full h-[350px]"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  title="Embedded media"
                />
              </div>
            ) : isVideo ? (
              <div className="w-full max-h-[350px] bg-[#040b08] flex items-center justify-center">
                <video
                  src={mediaSrc}
                  controls
                  muted
                  autoPlay
                  playsInline
                  loop
                  ref={mediaRef as React.RefObject<HTMLVideoElement>}
                  className="w-full max-h-[350px] object-contain"
                />
              </div>
            ) : isAudio ? (
              <audio
                ref={mediaRef as React.RefObject<HTMLAudioElement>}
                src={mediaSrc}
                controls
                className="w-full"
              />
          ) : isLink ? (
            <a
              href={mediaSrc}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center rounded-full border border-border bg-muted/40 px-3 py-1 text-xs text-foreground hover:bg-muted transition-colors"
            >
              Open link
            </a>
          ) : (
              <div className="w-full aspect-square bg-[#040b08] rounded-xl overflow-hidden flex items-center justify-center">
                <img
                  src={mediaSrc}
                  alt="Draft media"
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    console.error('Image failed to load:', mediaSrc);
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              </div>
            )}
          </div>
        )}

      <div className="flex flex-wrap gap-2 mb-4">
        <span className="badge bg-muted text-muted-foreground">{localDraft.category}</span>
        {localDraft.tags?.slice(0, 3).map((tag) => (
          <Link
            key={tag}
            href={`/feed/hashtag/${tag}`}
            className="badge bg-muted/50 text-muted-foreground hover:text-primary"
          >
            #{tag}
          </Link>
        ))}
      </div>

      <div className="mb-4 p-3 bg-muted/30 rounded-xl">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-muted-foreground">Progress to Proposition</span>
          <span className="text-sm font-medium text-primary">
            {yayCount}/{yaysToConvert} yays
          </span>
        </div>

        <div className="vote-bar">
          <div
            className="vote-bar-fill"
            style={{ width: `${progress}%` }}
          />
        </div>

        {yayCount >= yaysToConvert - 2 && yayCount < yaysToConvert && (
          <p className="text-xs text-accent mt-2 flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            Almost there! {yaysToConvert - yayCount} more yay
            {yaysToConvert - yayCount !== 1 ? 's' : ''} to convert
          </p>
        )}
      </div>

      <div className="flex items-center justify-between pt-4 border-t border-border">
        <div className="flex items-center gap-1">
          <button
            onClick={handleYay}
            disabled={isYaying}
            className={clsx(
              'flex items-center gap-2 px-4 py-2 rounded-xl transition-all duration-200',
              localDraft.hasYayed
                ? 'bg-emerald-500/20 text-emerald-500 ring-1 ring-emerald-500/30'
                : 'text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-500',
              isYaying && 'opacity-50 cursor-not-allowed'
            )}
          >
            <ThumbsUp className={clsx('w-4 h-4', localDraft.hasYayed && 'fill-current')} />
            <span className="text-sm font-medium">{yayCount}</span>
          </button>

          <button
            onClick={handleNay}
            disabled={isNaying}
            className={clsx(
              'flex items-center gap-2 px-4 py-2 rounded-xl transition-all duration-200',
              localDraft.hasNayed
                ? 'bg-rose-500/20 text-rose-500 ring-1 ring-rose-500/30'
                : 'text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500',
              isNaying && 'opacity-50 cursor-not-allowed'
            )}
          >
            <ThumbsDown className={clsx('w-4 h-4 inline mr-2' , localDraft.hasNayed && 'fill-current')} />
            <span className="text-sm font-medium">{nayCount}</span>
          </button>

          <Link
            href={`/drafts/${draftId}#comments`}
            className="px-4 py-2 rounded-xl text-muted-foreground hover:bg-muted"
          >
            <MessageCircle className="w-4 h-4 inline mr-2 " />
            <span className="text-sm">{safeNum(localDraft.commentCount)}</span>
          </Link>

          <button
            type="button"
            onClick={handleShare}
            className="px-4 py-2 rounded-xl text-muted-foreground hover:bg-muted"
          >
              <Share2 className="w-4 h-4 inline mr-2" />
              {safeNum(localDraft.shareCount)}
          </button>
        </div>

        <Link
          href={`/drafts/${draftId}`}
          className="flex items-center p-2 gap-2 text-sm text-primary hover:text-primary/80"
        >
          <span>View details</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        itemTitle={localDraft.title || 'Draft'}
        itemUrl={`${typeof window !== 'undefined' ? window.location.origin : ''}/drafts/${encodeURIComponent(draftId)}`}
      />
    </Card>
  );
}
