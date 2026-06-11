'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import clsx from 'clsx';
import { ThumbsUp, ThumbsDown, MessageCircle, Share2, Bookmark } from 'lucide-react';

import { Avatar, Card } from '@/components/ui';
import ImageGroup from '@/components/media/ImageGroup';
import { posts, primers, propositions, videos, communities, API_URL } from '@/lib/api';
import type { Post, Primer, Proposition, Video, Community } from '@/lib/api';
import PostActionsMenu from '@/components/feed/PostActionsMenu';
import { useAuthStore } from '@/store/auth';
import ShareDialog from '@/components/share/ShareDialog';
import ExpandableText, { getPlainText } from '@/components/text/ExpandableText';
import { showToast } from '@/lib/toast';

interface PostCardProps {
  post: Post;
  onUpdate?: (post: Post) => void;

  // ✅ NEW: lets the parent feed remove items (hide/delete/archive)
  onRemove?: (postId: string) => void;
}

export function PostCard({ post, onUpdate, onRemove }: PostCardProps) {
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();

  const [localPost, setLocalPost] = useState<Post>(post);
  const [isYaying, setIsYaying] = useState(false);
  const [isNaying, setIsNaying] = useState(false);
  const [isBookmarking, setIsBookmarking] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);
  const [repostItem, setRepostItem] = useState<Post | Primer | Proposition | Video | Community | null>(null);
  const [repostType, setRepostType] = useState<'post' | 'primer' | 'proposition' | 'video' | 'community' | null>(null);
  const mediaContainerRef = useRef<HTMLDivElement | null>(null);
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const repostMediaContainerRef = useRef<HTMLDivElement | null>(null);
  const repostMediaRef = useRef<HTMLMediaElement | null>(null);
  const [repostMuted, setRepostMuted] = useState(true);
  const [repostInView, setRepostInView] = useState(true);

  useEffect(() => {
    if (isYaying || isNaying || isBookmarking) return;

    setLocalPost((current) => {
      const currentId = normalizeId((current as any)?._id) || normalizeId((current as any)?.id);
      const incomingId = normalizeId((post as any)?._id) || normalizeId((post as any)?.id);
      if (
        currentId === incomingId &&
        ((current.hasYayed && !post.hasYayed) ||
          (current.hasNayed && !post.hasNayed) ||
          (current.hasBookmarked && !post.hasBookmarked))
      ) {
        return current;
      }
      return post;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post, isYaying, isNaying, isBookmarking]);

  const normalizeId = (value: any): string => {
    if (!value) return '';
    if (typeof value === 'string') {
      const raw = value.trim();
      const oid = raw.match(/[a-f0-9]{24}/i)?.[0];
      return oid || raw;
    }
    if (typeof value === 'number') return String(value);
    if (typeof value === 'object') {
      if (typeof value.$oid === 'string') return (value.$oid.match(/[a-f0-9]{24}/i)?.[0] || value.$oid.trim());
      if (typeof value.id === 'string') return (value.id.match(/[a-f0-9]{24}/i)?.[0] || value.id.trim());
      if (typeof value._id === 'string') return (value._id.match(/[a-f0-9]{24}/i)?.[0] || value._id.trim());
    }
    return '';
  };

  const postId = normalizeId((localPost as any)?._id) || normalizeId((localPost as any)?.id);

  const safeNum = (n: unknown) => (Number.isFinite(Number(n)) ? Number(n) : 0);
  const clamp0 = (n: number) => (n < 0 ? 0 : n);

  const requireAuth = (msg: string) => {
    showToast(msg);
    router.push('/auth/login');
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof window === 'undefined') return;

    setShareOpen(true);
  };

  const timeAgo = useMemo(() => {
    const raw = (localPost as any)?.createdAt;
    if (!raw) return 'just now';
    const d = new Date(String(raw));
    if (Number.isNaN(d.getTime())) return 'just now';
    return formatDistanceToNow(d, { addSuffix: true });
  }, [localPost]);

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

  const parseRepost = (content: string | undefined | null) => {
    if (!content) return null;
    const match = content.match(/::repost::(https?:\/\/[^\s]+)\s*/i);
    if (!match) return null;
    return match[1];
  };

  const repostUrl = parseRepost(localPost.content);
  const displayText = repostUrl
    ? localPost.content?.replace(/::repost::(https?:\/\/[^\s]+)\s*/i, '').trim()
    : localPost.content;
  const displayContent = stripUrlsFromContent(displayText ?? '');

  useEffect(() => {
    if (!repostUrl) {
      setRepostItem(null);
      setRepostType(null);
      return;
    }

    try {
      const url = new URL(repostUrl);
      const parts = url.pathname.split('/').filter(Boolean);
      const type = parts[0] as 'posts' | 'primers' | 'propositions' | 'the-floor' | 'communities' | undefined;
      const id = parts[1];
      const maybeVideoId = parts[2];
      if (!type || !id) return;

      const load = async () => {
        try {
          if (type === 'posts') {
            const res = await posts.getById(id);
            setRepostItem(res.data);
            setRepostType('post');
          } else if (type === 'primers') {
            const res = await primers.getById(id);
            setRepostItem(res.data);
            setRepostType('primer');
          } else if (type === 'propositions') {
            const res = await propositions.getById(id);
            setRepostItem(res.data as any);
            setRepostType('proposition');
          } else if (type === 'the-floor' && id === 'watch' && maybeVideoId) {
            const res = await videos.getById(maybeVideoId);
            setRepostItem(res.data as any);
            setRepostType('video');
          } else if (type === 'communities') {
            const res = await communities.getById(id);
            setRepostItem(res.data as any);
            setRepostType('community');
          }
        } catch {
          setRepostItem(null);
          setRepostType(null);
        }
      };

      load();
    } catch {
      setRepostItem(null);
      setRepostType(null);
    }
  }, [repostUrl]);

  const handleYay = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) return requireAuth('Please login to yay posts');
    if (!postId || isYaying) return;

    setIsYaying(true);

    const wasYayed = !!localPost.hasYayed;
    const wasNayed = !!localPost.hasNayed;

    let nextSnapshot: Post | null = null;
    setLocalPost((p) => {
      const yay = safeNum(p.yayCount);
      const nay = safeNum(p.nayCount);

      const next: Post = {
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
      if (wasYayed) await posts.removeYay(postId);
      else await posts.yay(postId);
      if (nextSnapshot) onUpdate?.(nextSnapshot);
    } catch (error: any) {
      setLocalPost((p) => ({
        ...p,
        hasYayed: wasYayed,
        hasNayed: wasNayed,
        yayCount: Math.max(0, safeNum(p.yayCount) + (wasYayed ? 1 : -1)),
        nayCount: Math.max(0, safeNum(p.nayCount) + (wasNayed ? 1 : 0)),
      }));
      showToast(error?.message || 'Failed to yay');
    } finally {
      setIsYaying(false);
    }
  };

  const handleNay = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) return requireAuth('Please login to nay posts');
    if (!postId || isNaying) return;

    setIsNaying(true);

    const wasYayed = !!localPost.hasYayed;
    const wasNayed = !!localPost.hasNayed;

    let nextSnapshot: Post | null = null;
    setLocalPost((p) => {
      const yay = safeNum(p.yayCount);
      const nay = safeNum(p.nayCount);

      const next: Post = {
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
      if (wasNayed) await posts.removeNay(postId);
      else await posts.nay(postId);
      if (nextSnapshot) onUpdate?.(nextSnapshot);
    } catch (error: any) {
      setLocalPost((p) => ({
        ...p,
        hasYayed: wasYayed,
        hasNayed: wasNayed,
        yayCount: Math.max(0, safeNum(p.yayCount) + (wasYayed ? 1 : 0)),
        nayCount: Math.max(0, safeNum(p.nayCount) + (wasNayed ? 1 : -1)),
      }));
      showToast(error?.message || 'Failed to nay');
    } finally {
      setIsNaying(false);
    }
  };

  const handleBookmark = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) return requireAuth('Please login to bookmark posts');
    if (!postId || isBookmarking) return;

    setIsBookmarking(true);

    const wasBookmarked = !!localPost.hasBookmarked;

    let nextSnapshot: Post | null = null;
    setLocalPost((p) => {
      const next: Post = { ...p, hasBookmarked: !wasBookmarked };
      nextSnapshot = next;
      return next;
    });

    try {
      if (wasBookmarked) await posts.removeBookmark(postId);
      else await posts.bookmark(postId);
      if (nextSnapshot) onUpdate?.(nextSnapshot);
    } catch (error: any) {
      setLocalPost((p) => ({ ...p, hasBookmarked: wasBookmarked }));
      showToast(error?.message || 'Failed to update bookmark');
    } finally {
      setIsBookmarking(false);
    }
  };

  const mediaUrls = localPost.mediaUrls ?? [];
  const mediaTypes = localPost.mediaTypes ?? [];
  const contentUrl =
    typeof localPost.content === 'string'
      ? (localPost.content.match(/https?:\/\/[^\s]+/i)?.[0] ?? null)
      : null;
  const firstMedia = mediaUrls[0] ?? contentUrl ?? null;
  const firstMediaType = mediaTypes[0] ?? (contentUrl ? 'link' : undefined);

  const apiOrigin = API_URL.replace(/\/api\/v1$/, '');
  const mediaSrc =
    firstMedia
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

  const authorUsername = localPost.author?.username;
  const postType = localPost.postType ?? 'STANDARD';
  const isSponsored = postType === 'SPONSORED';
  const isPublicService = postType === 'PUBLIC_SERVICE';
  const isAnonymous = !!localPost.isAnonymous && !isPublicService;
  const authorDisplayName = isPublicService
    ? "Clerk's Office"
    : localPost.author?.displayName || 'User';
  const authorAvatar = isPublicService
    ? localPost.author?.avatar ?? '/users/clerkbot.png'
    : localPost.author?.avatar;

  const isAuthor =
    !!user?.id && !!localPost.author?.id && user.id === localPost.author.id;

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
  const isLink = firstMediaType === 'link';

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

  useEffect(() => {
    const container = repostMediaContainerRef.current;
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
        setRepostInView(entry.isIntersecting);
        if (!entry.isIntersecting) {
          if (repostMediaRef.current) repostMediaRef.current.muted = true;
        }
      },
      { root, threshold: 0.2 }
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, [repostType, repostItem]);

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between mb-4">
        {isAnonymous ? (
          <div className="flex items-center gap-3">
            <Avatar src={null} name="Anonymous" size="md" />
            <div>
              <div className="font-semibold text-foreground">Anonymous</div>
              <div className="text-sm text-muted-foreground">{timeAgo}</div>
            </div>
          </div>
        ) : isSponsored ? (
          <div className="flex items-center gap-3">
            <div className="badge badge-ad uppercase tracking-wide">
              Sponsored
            </div>
            <div className="text-sm text-muted-foreground">{timeAgo}</div>
          </div>
        ) : (
          <Link
            href={authorUsername ? `/profile/${authorUsername}` : '#'}
            className="flex items-center gap-3"
          >
            <Avatar userId={localPost.author?.id ?? null} src={authorAvatar} name={authorDisplayName} size="md" />
            <div>
              <div className="font-semibold text-foreground">
                {authorDisplayName}
                {isPublicService && (
                  <span className="ml-2 inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-500">
                    Public Service
                  </span>
                )}
              </div>
              <div className="text-sm text-muted-foreground">{timeAgo}</div>
            </div>
          </Link>
        )}

        {/* ✅ REAL menu (not dead button) */}
        <PostActionsMenu
          itemId={postId}
          kind="post"
          isAuthor={isAuthor}
          onEdit={() => router.push(`/create?type=post&edit=${encodeURIComponent(postId)}`)}
          onHide={() => onRemove?.(postId)}
          onArchived={(updated) => {
            // remove from visible feed (or if you want, keep + show badge)
            onRemove?.(postId);
            onUpdate?.(updated as Post);
          }}
          onDeleted={() => onRemove?.(postId)}
          onShare={() => setShareOpen(true)}
        />
      </div>

      <Link href={`/posts/${postId}`}>
        <p className="mb-4 text-foreground">
          <ExpandableText text={displayContent ?? ''} />
        </p>
      </Link>

      {repostUrl && repostItem && repostType === 'community' && (
        <Link href={`/communities/${(repostItem as any).id}`} className="block mb-4">
          <div className="rounded-xl border border-border overflow-hidden hover:border-primary/40 transition-colors">
            {/* Cover strip */}
            <div className="h-20 bg-muted relative">
              {(repostItem as any).coverImage && (
                <img src={(repostItem as any).coverImage} alt="" className="w-full h-full object-contain" />
              )}
              <div className="absolute bottom-0 translate-y-1/2 left-4">
                <Avatar
                  src={(repostItem as any).avatar ?? undefined}
                  name={(repostItem as any).name}
                  size="md"
                  className="ring-2 ring-card"
                />
              </div>
            </div>
            <div className="pt-8 px-4 pb-4 bg-card">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold text-foreground leading-tight line-clamp-1">
                  {(repostItem as any).name}
                </h3>
                {(repostItem as any).isPublic
                  ? <span className="text-xs text-muted-foreground shrink-0">Public</span>
                  : <span className="text-xs text-muted-foreground shrink-0">Private</span>}
              </div>
              {(repostItem as any).description && (
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                  {(repostItem as any).description}
                </p>
              )}
              <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                <span>{((repostItem as any).memberCount ?? 0).toLocaleString()} members</span>
                <span className="text-primary font-medium">View community →</span>
              </div>
            </div>
          </div>
        </Link>
      )}

      {repostUrl && repostItem && repostType && repostType !== 'community' && (
        <div className="mb-4 rounded-xl border border-border bg-muted/30 p-3">
          {repostType === 'video' ? (
            <div className="flex items-center gap-2 mb-2">
              <Avatar
                src={(repostItem as any).channel?.avatar ?? null}
                name={(repostItem as any).channel?.name || 'Channel'}
                size="sm"
              />
              <div className="text-sm">
                <div className="font-medium text-foreground">
                  {(repostItem as any).channel?.name || 'Channel'}
                </div>
              </div>
            </div>
          ) : (
          <Link
            href={(repostItem as any).author?.username ? `/profile/${encodeURIComponent((repostItem as any).author.username)}` : '#'}
            className="flex items-center gap-2 mb-2 hover:opacity-80 transition-opacity"
          >
            <Avatar
              userId={(repostItem as any).author?.id ?? (repostItem as any).author?._id ?? null}
              src={(repostItem as any).author?.avatar ?? null}
              name={(repostItem as any).author?.displayName || 'User'}
              size="sm"
            />
            <div className="text-sm">
              <div className="font-medium text-foreground">
                {(repostItem as any).author?.displayName || 'User'}
              </div>
              {(repostItem as any).author?.username && (
                <div className="text-muted-foreground text-xs">
                  @{(repostItem as any).author?.username}
                </div>
              )}
            </div>
          </Link>
          )}

          {(repostItem as any).title && (
            <div className="text-sm font-semibold text-foreground mb-1">
              {(repostItem as any).title}
            </div>
          )}

          <div className="text-sm text-muted-foreground whitespace-pre-wrap mb-2">
            <ExpandableText
              text={
                repostType === 'video'
                  ? stripUrls((repostItem as any).description ?? '')
                  : stripUrls((repostItem as any).content ?? '')
              }
            />
          </div>

          <div ref={repostMediaContainerRef}>
            {(() => {
              if (repostType === 'video') {
                const vidId = (repostItem as any)?.id ?? (repostItem as any)?._id ?? '';
                const thumb = (repostItem as any).thumbnailUrl || '/thumbnails/thumb_2.png';
                const rawMedia = (repostItem as any).mediaUrl ?? '';
                const mediaType = String((repostItem as any).mediaType ?? '');
                const videoSrc =
                  rawMedia && (rawMedia.startsWith('http') || rawMedia.startsWith('data:'))
                    ? rawMedia
                    : `${API_URL.replace(/\/api\/v1$/, '')}${rawMedia.startsWith('/') ? '' : '/'}${rawMedia}`;
                return (
                  <div className="relative aspect-video rounded-lg overflow-hidden bg-[#040b08]/70">
                  <Link href={`/the-floor/watch/${vidId}`} className="absolute inset-0 block">
                    {mediaType.startsWith('video') ? (
                      <video
                        src={videoSrc}
                        muted={repostMuted}
                        autoPlay
                        playsInline
                        loop
                        ref={repostMediaRef as React.RefObject<HTMLVideoElement>}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <img src={thumb} alt="Video thumbnail" className="w-full h-full object-contain" />
                    )}
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="rounded-full bg-black/60 px-3 py-2 text-xs text-white">Watch video</div>
                    </div>
                  </Link>
                  {mediaType.startsWith('video') ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setRepostMuted((prev) => {
                          const next = !prev;
                          if (repostMediaRef.current) repostMediaRef.current.muted = next;
                          return next;
                        });
                      }}
                      className="absolute bottom-2 left-2 z-10 rounded-full bg-black/70 px-2 py-1 text-xs text-white hover:bg-black/80"
                    >
                      {repostMuted ? 'Unmute' : 'Mute'}
                    </button>
                  ) : null}
                </div>
                );
              }
              const mediaUrls = Array.isArray((repostItem as any).mediaUrls)
                ? (repostItem as any).mediaUrls
                : [];
            const mediaTypes = Array.isArray((repostItem as any).mediaTypes)
              ? (repostItem as any).mediaTypes
              : [];
            const raw = mediaUrls[0];
            if (!raw) return null;

            const src =
              raw && (raw.startsWith('http') || raw.startsWith('data:'))
                ? raw
                : `${API_URL.replace(/\/api\/v1$/, '')}${raw.startsWith('/') ? '' : '/'}${raw}`;
            const type = mediaTypes[0] ?? '';
            const isLink = type === 'link';

            const embed = (() => {
              try {
                const u = new URL(src);
                const host = u.hostname.replace(/^www\./, '').toLowerCase();
                if (host === 'youtu.be' || host.includes('youtube.com')) {
                  let videoId = '';
                  if (host === 'youtu.be') videoId = u.pathname.replace('/', '');
                  else if (u.pathname.startsWith('/embed/')) videoId = u.pathname.split('/embed/')[1] || '';
                  else if (u.pathname.startsWith('/shorts/')) videoId = u.pathname.split('/shorts/')[1] || '';
                  else videoId = u.searchParams.get('v') || '';
                  if (!videoId) return null;
                  return `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&playsinline=1`;
                }
                if (host.includes('facebook.com') || host === 'fb.watch') {
                  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(src)}&show_text=false&width=560`;
                }
                return null;
              } catch {
                return null;
              }
            })();

            const embedSrc = embed ? (repostInView ? embed : 'about:blank') : null;

            if (embedSrc) {
              return (
                <div className="w-full max-h-[350px] bg-[#040b08] flex items-center justify-center rounded-lg overflow-hidden">
                  <iframe
                    src={embedSrc}
                    className="w-full h-[350px]"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    title="Reposted media"
                  />
                </div>
              );
            }

            if (isLink) {
              return (
                <a
                  href={src}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center rounded-full border border-border bg-muted/40 px-3 py-1 text-xs text-foreground hover:bg-muted transition-colors"
                >
                  Open shared link
                </a>
              );
            }

            return (
              <div className="w-full aspect-square bg-[#040b08] rounded-lg overflow-hidden flex items-center justify-center">
                <img
                  src={src}
                  alt="Reposted media"
                  className="w-full h-full object-contain"
                />
              </div>
            );
            })()}
          </div>

          <div
            className={clsx(
              'mt-2 text-xs font-medium',
              repostType === 'post' && 'text-post',
              repostType === 'primer' && 'text-primer',
              repostType === 'proposition' && 'text-proposition',
              repostType === 'video' && 'text-ad',
              repostType === 'community' && 'text-draft'
            )}
          >
            {repostType === 'post'
              ? 'Original Post'
              : repostType === 'primer'
                ? 'Original Primer'
                : repostType === 'proposition'
                  ? 'Original Proposition'
                  : 'Original Video'}
          </div>
        </div>
      )}

      {repostUrl && !repostItem && repostType === null && (
        <a href={repostUrl} target="_blank" rel="noopener noreferrer"
          className="mb-4 block rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground hover:bg-muted/50 truncate">
          {repostUrl}
        </a>
      )}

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
                alt="Post media"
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

      <div className="flex items-center justify-between pt-4 border-t border-border">
        <div className="flex items-center gap-1">
          <button
  onClick={handleYay}
  disabled={isYaying}
  className={clsx(
    'flex items-center gap-2 px-4 py-2 rounded-xl transition-all duration-200',
    localPost.hasYayed
      ? 'bg-emerald-500/20 text-emerald-500 ring-1 ring-emerald-500/30'
      : 'text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-500',
    isYaying && 'opacity-60 cursor-not-allowed'
  )}
>
  <ThumbsUp className={clsx('w-4 h-4', localPost.hasYayed && 'fill-current')} />
  <span className="text-sm font-medium">{safeNum(localPost.yayCount)}</span>
</button>

<button
  onClick={handleNay}
  disabled={isNaying}
  className={clsx(
    'flex items-center gap-2 px-4 py-2 rounded-xl transition-all duration-200',
    localPost.hasNayed
      ? 'bg-rose-500/20 text-rose-500 ring-1 ring-rose-500/30'
      : 'text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500',
    isNaying && 'opacity-60 cursor-not-allowed'
  )}
>
  <ThumbsDown className={clsx('w-4 h-4', localPost.hasNayed && 'fill-current')} />
  <span className="text-sm font-medium">{safeNum(localPost.nayCount)}</span>
</button>

          <Link
            href={`/posts/${postId}#comments`}
            className="px-4 py-2 rounded-xl text-muted-foreground hover:bg-muted"
          >
            <MessageCircle className="w-4 h-4 inline mr-2" />
            {safeNum(localPost.commentCount)}
          </Link>

          <button
            type="button"
            onClick={handleShare}
            className="px-4 py-2 rounded-xl text-muted-foreground hover:bg-muted"
          >
            <Share2 className="w-4 h-4 inline mr-2" />
            {safeNum(localPost.shareCount)}
          </button>
        </div>

        <button
          type="button"
          onClick={handleBookmark}
          className={clsx(
            'p-2 rounded-xl',
            localPost.hasBookmarked ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:bg-muted'
          )}
        >
          <Bookmark className={clsx('w-4 h-4', localPost.hasBookmarked && 'fill-current')} />
        </button>
      </div>

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        itemTitle={getPlainText(localPost.content).slice(0, 60) || 'Post'}
        itemUrl={`${typeof window !== 'undefined' ? window.location.origin : ''}/posts/${encodeURIComponent(postId)}`}
      />
    </Card>
  );
}

export default PostCard;
