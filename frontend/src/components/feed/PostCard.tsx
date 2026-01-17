'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import clsx from 'clsx';
import { ThumbsUp, ThumbsDown, MessageCircle, Share2, Bookmark } from 'lucide-react';

import { Avatar, Card } from '@/components/ui';
import { posts, API_URL } from '@/lib/api';
import type { Post } from '@/lib/api';
import PostActionsMenu from '@/components/feed/PostActionsMenu';
import { useAuthStore } from '@/store/auth';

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

 useEffect(() => {
  const nextId = String((post as any)?._id ?? post?.id ?? "");
  const curId = String((localPost as any)?._id ?? localPost?.id ?? "");

  if (nextId && curId && nextId !== curId) setLocalPost(post);
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [post?.id, (post as any)?._id]);

  const postId = (localPost as any)?._id ?? localPost.id;

  const safeNum = (n: unknown) => (Number.isFinite(Number(n)) ? Number(n) : 0);
  const clamp0 = (n: number) => (n < 0 ? 0 : n);

  const requireAuth = (msg: string) => {
    alert(msg);
    router.push('/auth/login');
  };

  const timeAgo = useMemo(() => {
    const raw = (localPost as any)?.createdAt;
    if (!raw) return 'just now';
    const d = new Date(String(raw));
    if (Number.isNaN(d.getTime())) return 'just now';
    return formatDistanceToNow(d, { addSuffix: true });
  }, [localPost]);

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
    } finally {
      setIsBookmarking(false);
    }
  };

  const mediaUrls = localPost.mediaUrls ?? [];
  const firstMedia = mediaUrls[0];

  const apiOrigin = API_URL.replace(/\/api\/v1$/, '');
  const mediaSrc =
    firstMedia
      ? firstMedia.startsWith('http') || firstMedia.startsWith('data:')
        ? firstMedia
        : `${apiOrigin}${firstMedia.startsWith('/') ? '' : '/'}${firstMedia}`
      : null;

  const isAnonymous = !!localPost.isAnonymous;
  const authorUsername = localPost.author?.username;

  const isAuthor =
    !!user?.id && !!localPost.author?.id && user.id === localPost.author.id;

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
        ) : (
          <Link
            href={authorUsername ? `/profile/${authorUsername}` : '#'}
            className="flex items-center gap-3"
          >
            <Avatar
              src={localPost.author?.avatar}
              name={localPost.author?.displayName || 'User'}
              size="md"
            />
            <div>
              <div className="font-semibold text-foreground">
                {localPost.author?.displayName || 'User'}
              </div>
              <div className="text-sm text-muted-foreground">{timeAgo}</div>
            </div>
          </Link>
        )}

        {/* ✅ REAL menu (not dead button) */}
        <PostActionsMenu
          postId={postId}
          isAuthor={isAuthor}
          onHide={() => onRemove?.(postId)}
          onArchived={(updated) => {
            // remove from visible feed (or if you want, keep + show badge)
            onRemove?.(postId);
            onUpdate?.(updated);
          }}
          onPinned={() => {
            // UI-only unless you add endpoint
            // you could also move it to top via parent if you want
          }}
          onDeleted={() => onRemove?.(postId)}
        />
      </div>

      <Link href={`/posts/${postId}`}>
        <p className="whitespace-pre-wrap mb-4">{localPost.content}</p>
      </Link>

      {mediaSrc && (
        <div className="mb-4 rounded-xl overflow-hidden">
          <img
            src={mediaSrc}
            alt="Post media"
            className="w-full max-h-96 object-cover"
            onError={(e) => {
              console.error('Image failed to load:', mediaSrc);
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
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
      ? 'bg-accent/20 text-accent'
      : 'text-muted-foreground hover:bg-accent/10 hover:text-accent',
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
      ? 'bg-muted text-foreground'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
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

          <button type="button" className="px-4 py-2 rounded-xl text-muted-foreground hover:bg-muted">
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
    </Card>
  );
}

export default PostCard;
