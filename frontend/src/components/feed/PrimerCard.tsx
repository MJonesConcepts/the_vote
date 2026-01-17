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
import { primers, type Primer, API_URL } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { useRouter } from 'next/navigation';

interface PrimerCardProps {
  primer: Primer;
  onUpdate?: (primer: Primer) => void;
}

export function PrimerCard({ primer, onUpdate }: PrimerCardProps) {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();

  const [isYaying, setIsYaying] = useState(false);
  const [isNaying, setIsNaying] = useState(false);
  const [localPrimer, setLocalPrimer] = useState<Primer>(primer);
  const [showConvertedBanner, setShowConvertedBanner] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // keep local state in sync if parent updates primer
  useEffect(() => {
  if (primer?.id !== localPrimer?.id) setLocalPrimer(primer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [primer?.id]);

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

  const yaysToConvert = 10;

  const yayCount = safeNum(localPrimer.yayCount);
  const nayCount = safeNum(localPrimer.nayCount);
  const progress = Math.min((yayCount / yaysToConvert) * 100, 100);

  // ✅ Safe createdAt formatting (prevents RangeError)
  const timeAgo = useMemo(() => {
    const raw = (localPrimer as any)?.createdAt;
    if (!raw) return 'just now';
    const d = new Date(String(raw));
    if (Number.isNaN(d.getTime())) return 'just now';
    return formatDistanceToNow(d, { addSuffix: true });
  }, [localPrimer]);

  const handleYay = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!isAuthenticated) return requireAuth('Please login to yay primers');
    if (isYaying) return;

    setIsYaying(true);

    const wasYayed = !!localPrimer.hasYayed;
    const wasNayed = !!localPrimer.hasNayed;

    // optimistic update snapshot
    let nextSnapshot: Primer | null = null;

    setLocalPrimer((p) => {
      const yay = safeNum(p.yayCount);
      const nay = safeNum(p.nayCount);

      const next: Primer = {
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
        await primers.removeYay(localPrimer.id);
      } else {
        const res = await primers.yay(localPrimer.id);

        const converted = !!res?.data?.converted;
        const propositionId = res?.data?.propositionId;

        if (converted && propositionId) {
          setShowConvertedBanner(true);
          window.setTimeout(() => {
            if (mountedRef.current) router.push(`/propositions/${propositionId}`);
          }, 1200);
        }
      }

      if (nextSnapshot) onUpdate?.(nextSnapshot);
    } catch (error: any) {
      // revert to previous state
      setLocalPrimer((p) => {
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

    if (!isAuthenticated) return requireAuth('Please login to nay primers');
    if (isNaying) return;

    setIsNaying(true);

    const wasYayed = !!localPrimer.hasYayed;
    const wasNayed = !!localPrimer.hasNayed;

    let nextSnapshot: Primer | null = null;

    setLocalPrimer((p) => {
      const yay = safeNum(p.yayCount);
      const nay = safeNum(p.nayCount);

      const next: Primer = {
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
      if (wasNayed) await primers.removeNay(localPrimer.id);
      else await primers.nay(localPrimer.id);

      if (nextSnapshot) onUpdate?.(nextSnapshot);
    } catch (error: any) {
      setLocalPrimer((p) => {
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

  const mediaUrls = localPrimer.mediaUrls ?? [];
  const firstMedia = mediaUrls[0];
  const apiOrigin = API_URL.replace(/\/api\/v1$/, '');
  const mediaSrc = firstMedia
    ? firstMedia.startsWith('http') || firstMedia.startsWith('data:')
      ? firstMedia
      : `${apiOrigin}${firstMedia.startsWith('/') ? '' : '/'}${firstMedia}`
    : null;

  if (showConvertedBanner) {
    return (
      <Card className="animate-scale-in bg-gradient-to-r from-primary/20 to-accent/20 border-primary/50 p-6">
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <Sparkles className="w-12 h-12 text-primary mb-4 animate-pulse" />
          <h3 className="text-xl font-bold text-primary mb-2">Primer Converted!</h3>
          <p className="text-muted-foreground">
            This primer has reached {yaysToConvert} yays and is now a proposition!
          </p>
          <p className="text-muted-foreground text-sm mt-2">Redirecting to vote...</p>
        </div>
      </Card>
    );
  }

  // ✅ Anonymous should NOT link to a profile
  const authorHref = localPrimer.isAnonymous
    ? null
    : `/profile/${localPrimer.author?.username || 'anonymous'}`;

  return (
    <Card className="animate-fade-in relative overflow-hidden p-4">
      {toast && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-foreground text-background rounded-lg shadow-lg text-sm animate-fade-in">
          {toast}
        </div>
      )}

      <div className="absolute top-0 left-0 right-0 h-1 bg-muted">
        <div
          className="h-full bg-gradient-to-r from-accent to-primary transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="flex items-start justify-between mb-4 pt-2">
        {authorHref ? (
          <Link href={authorHref} className="flex items-center gap-3">
            <Avatar
              src={localPrimer.author?.avatar}
              name={localPrimer.author?.displayName || 'User'}
              size="md"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground hover:underline">
                  {localPrimer.author?.displayName || 'User'}
                </span>
                {localPrimer.author?.isVerified && <span className="text-primary">✓</span>}
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>@{localPrimer.author?.username}</span>
                <span>·</span>
                <span>{timeAgo}</span>
              </div>
            </div>
          </Link>
        ) : (
          <div className="flex items-center gap-3 cursor-default">
            <Avatar src={null} name="Anonymous" size="md" />
            <div>
              <div className="font-semibold text-foreground">Anonymous</div>
              <div className="text-sm text-muted-foreground">{timeAgo}</div>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <span className="badge badge-primary flex items-center gap-1">
            <Lightbulb className="w-3 h-3" />
            Primer
          </span>
        </div>
      </div>

      <Link href={`/primers/${localPrimer.id}`}>
        <h3 className="text-lg font-semibold text-foreground mb-2 hover:text-primary transition-colors">
          {localPrimer.title}
        </h3>
        <p className="text-muted-foreground whitespace-pre-wrap mb-4 line-clamp-3">
          {localPrimer.content}
        </p>
      </Link>

      {mediaSrc && (
        <div className="mb-4 rounded-xl overflow-hidden">
          <img
            src={mediaSrc}
            alt="Primer media"
            className="w-full max-h-96 object-cover"
            onError={(e) => {
              console.error('Image failed to load:', mediaSrc);
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        </div>
      )}

      <div className="flex flex-wrap gap-2 mb-4">
        <span className="badge bg-muted text-muted-foreground">{localPrimer.category}</span>
        {localPrimer.tags?.slice(0, 3).map((tag) => (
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
            className="vote-bar-fill bg-gradient-to-r from-accent to-primary"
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
              localPrimer.hasYayed
                ? 'bg-accent/20 text-accent'
                : 'text-muted-foreground hover:bg-accent/10 hover:text-accent',
              isYaying && 'opacity-50 cursor-not-allowed'
            )}
          >
            <ThumbsUp className={clsx('w-4 h-4', localPrimer.hasYayed && 'fill-current')} />
            <span className="text-sm font-medium">{yayCount}</span>
          </button>

          <button
            onClick={handleNay}
            disabled={isNaying}
            className={clsx(
              'flex items-center gap-2 px-4 py-2 rounded-xl transition-all duration-200',
              localPrimer.hasNayed
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              isNaying && 'opacity-50 cursor-not-allowed'
            )}
          >
            <ThumbsDown className={clsx('w-4 h-4 inline mr-2' , localPrimer.hasNayed && 'fill-current')} />
            <span className="text-sm font-medium">{nayCount}</span>
          </button>

          <Link
            href={`/primers/${localPrimer.id}#comments`}
            className="px-4 py-2 rounded-xl text-muted-foreground hover:bg-muted"
          >
            <MessageCircle className="w-4 h-4 inline mr-2 " />
            <span className="text-sm">{safeNum(localPrimer.commentCount)}</span>
          </Link>

          <button type="button" className="px-4 py-2 rounded-xl text-muted-foreground hover:bg-muted">
              <Share2 className="w-4 h-4 inline mr-2" />
              {safeNum(localPrimer.shareCount)}
          </button>
        </div>

        <Link
          href={`/primers/${localPrimer.id}`}
          className="flex items-center p-2 gap-2 text-sm text-primary hover:text-primary/80"
        >
          <span>View details</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </Card>
  );
}
