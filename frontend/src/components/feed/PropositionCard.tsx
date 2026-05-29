'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow, differenceInDays, differenceInHours } from 'date-fns';
import { clsx } from 'clsx';
import { Clock, Users, CheckCircle2, MessageCircle, Share2, ThumbsUp, ThumbsDown } from 'lucide-react';

import { Avatar, Card } from '@/components/ui';
import { propositions, type Proposition, API_URL } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import ShareDialog from '@/components/share/ShareDialog';
import RichTextRenderer from '@/components/richtext/RichTextRenderer';

type VoteOption = NonNullable<Proposition['options']>[number];

interface PropositionCardProps {
  proposition: Proposition;
  compact?: boolean;
  onUpdate?: (proposition: Proposition) => void;
}

export function PropositionCard({ proposition, compact = false, onUpdate }: PropositionCardProps) {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();

  const [localProp, setLocalProp] = useState<Proposition>(proposition);
  const [isVoting, setIsVoting] = useState(false);
  const [isYaying, setIsYaying] = useState(false);
  const [isNaying, setIsNaying] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const mediaContainerRef = useRef<HTMLDivElement | null>(null);
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const getVotedOptionId = (p: Proposition) =>
    p.userVote?.optionId ?? p.userVoteOptionId ?? null;

  const [selectedOption, setSelectedOption] = useState<string | null>(getVotedOptionId(proposition));
  const [toast, setToast] = useState<string | null>(null);
  const [textResponse, setTextResponse] = useState('');

  useEffect(() => {
    // Don't overwrite local state while a vote is in flight — the feed re-renders
    // frequently (notification counts, scroll events) and creates new prop references
    // even when the underlying data hasn't changed.
    if (isVoting || isYaying || isNaying) return;

    setLocalProp((current) => {
      // If the user has already voted locally but the incoming prop is stale (feed
      // hasn't refreshed yet), keep the voted state rather than regressing.
      if (current.hasVoted && !proposition.hasVoted && current.id === proposition.id) {
        return current;
      }
      if (
        current.id === proposition.id &&
        ((current.hasYayed && !proposition.hasYayed) || (current.hasNayed && !proposition.hasNayed))
      ) {
        return current;
      }
      return proposition;
    });
    setSelectedOption((currentSelected) => {
      const incoming = getVotedOptionId(proposition);
      if (currentSelected && !incoming) return currentSelected;
      return incoming;
    });
    setTextResponse('');
  }, [proposition, isVoting, isYaying, isNaying]);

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

  const isActive = localProp.status === 'VOTING';

  const votedOptionId = getVotedOptionId(localProp);
  const hasVoted = !!localProp.hasVoted || !!votedOptionId || !!localProp.userVote;

  const createdAgo = useMemo(() => {
    const raw = (localProp as any)?.createdAt;
    if (!raw) return 'just now';
    const d = new Date(String(raw));
    if (Number.isNaN(d.getTime())) return 'just now';
    return formatDistanceToNow(d, { addSuffix: true });
  }, [localProp]);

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

  const displayContent = stripUrlsFromContent(localProp.content ?? '');

  const { timeLeftLabel } = useMemo(() => {
    const raw = (localProp as any)?.votingEndsAt;
    const end = raw ? new Date(String(raw)) : null;

    if (!end || Number.isNaN(end.getTime())) {
      return { timeLeftLabel: 'Ending soon' };
    }

    const now = new Date();
    const dLeft = differenceInDays(end, now);
    const hLeft = differenceInHours(end, now);

    let label = 'Ending soon';
    if (dLeft > 0) label = `${dLeft} day${dLeft !== 1 ? 's' : ''} left`;
    else if (hLeft > 0) label = `${hLeft} hour${hLeft !== 1 ? 's' : ''} left`;

    return { timeLeftLabel: label };
  }, [localProp]);

  const getErrorMessage = (error: any) => {
    return (
      error?.message ||
      error?.data?.message ||
      error?.data?.error ||
      error?.error ||
      'Failed to vote'
    );
  };

  const requireInteractionAuth = (message: string) => {
    showToast(message);
    window.setTimeout(() => {
      if (mountedRef.current) router.push('/auth/login');
    }, 1500);
  };

  const handleYay = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) return requireInteractionAuth('Please login to yay propositions');
    if (isYaying) return;

    setIsYaying(true);
    const previous = localProp;
    const wasYayed = !!localProp.hasYayed;
    const wasNayed = !!localProp.hasNayed;
    const optimistic: Proposition = {
      ...localProp,
      hasYayed: !wasYayed,
      hasNayed: false,
      yayCount: Math.max(0, Number(localProp.yayCount || 0) + (wasYayed ? -1 : 1)),
      nayCount: Math.max(0, Number(localProp.nayCount || 0) - (wasNayed ? 1 : 0)),
    };

    setLocalProp(optimistic);
    onUpdate?.(optimistic);

    try {
      const response = wasYayed
        ? await propositions.removeYay(localProp.id)
        : await propositions.yay(localProp.id);
      const next: Proposition = {
        ...optimistic,
        yayCount: response.data?.yayCount ?? optimistic.yayCount,
      };
      setLocalProp(next);
      onUpdate?.(next);
    } catch (error: any) {
      setLocalProp(previous);
      onUpdate?.(previous);
      showToast(getErrorMessage(error));
    } finally {
      setIsYaying(false);
    }
  };

  const handleNay = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) return requireInteractionAuth('Please login to nay propositions');
    if (isNaying) return;

    setIsNaying(true);
    const previous = localProp;
    const wasYayed = !!localProp.hasYayed;
    const wasNayed = !!localProp.hasNayed;
    const optimistic: Proposition = {
      ...localProp,
      hasNayed: !wasNayed,
      hasYayed: false,
      nayCount: Math.max(0, Number(localProp.nayCount || 0) + (wasNayed ? -1 : 1)),
      yayCount: Math.max(0, Number(localProp.yayCount || 0) - (wasYayed ? 1 : 0)),
    };

    setLocalProp(optimistic);
    onUpdate?.(optimistic);

    try {
      const response = wasNayed
        ? await propositions.removeNay(localProp.id)
        : await propositions.nay(localProp.id);
      const next: Proposition = {
        ...optimistic,
        nayCount: response.data?.nayCount ?? optimistic.nayCount,
      };
      setLocalProp(next);
      onUpdate?.(next);
    } catch (error: any) {
      setLocalProp(previous);
      onUpdate?.(previous);
      showToast(getErrorMessage(error));
    } finally {
      setIsNaying(false);
    }
  };

  const handleVote = async (optionId: string) => {
    if (!isAuthenticated) {
      showToast('Please login to vote');
      window.setTimeout(() => {
        if (mountedRef.current) router.push('/auth/login');
      }, 1500);
      return;
    }

    if (isVoting || hasVoted || !isActive) return;
    setIsVoting(true);

    const previous = localProp;
    const previousSelected = selectedOption;
    const previousText = textResponse;
    const previousTotal = Number(localProp.totalVotes || 0);
    const nextTotal = previousTotal + 1;
    const optimisticOptions = (localProp.options || []).map((option) => {
      const voteCount = Number(option.voteCount || 0) + (option.id === optionId ? 1 : 0);
      return {
        ...option,
        voteCount,
        percentage: nextTotal > 0 ? (voteCount / nextTotal) * 100 : 0,
      };
    });
    const optimistic: Proposition = {
      ...localProp,
      options: optimisticOptions,
      totalVotes: nextTotal,
      hasVoted: true,
      userVoteOptionId: optionId,
      userVote: { optionId, isAnonymous: false } as any,
    };

    setLocalProp(optimistic);
    setSelectedOption(optionId);
    setTextResponse('');
    onUpdate?.(optimistic);

    try {
      const response = await propositions.vote(
        localProp.id,
        optionId,
        previousText.trim() || undefined
      );

      const next: Proposition = {
        ...optimistic,
        options: response.data.options.length > 0 ? response.data.options : optimistic.options,
        totalVotes: response.data.totalVotes,
        hasVoted: true,
        userVoteOptionId: optionId,
        // keep for backward compatibility if any code still checks it
        userVote: { optionId, isAnonymous: false } as any,
      };

      setLocalProp(next);
      setSelectedOption(optionId);
      setTextResponse('');
      onUpdate?.(next);
    } catch (error: any) {
      console.error('Failed to vote:', error);
      setLocalProp(previous);
      setSelectedOption(previousSelected);
      setTextResponse(previousText);
      onUpdate?.(previous);
      showToast(getErrorMessage(error));
    } finally {
      setIsVoting(false);
    }
  };

  const mediaUrls = localProp.mediaUrls ?? [];
  const mediaTypes = localProp.mediaTypes ?? [];
  const contentUrl =
    typeof localProp.content === 'string'
      ? (localProp.content.match(/https?:\/\/[^\s]+/i)?.[0] ?? null)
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

  const handleShare = () => {
    if (typeof window === 'undefined') return;
    setShareOpen(true);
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

  const getOptionColor = (_option: VoteOption, index: number) => {
    const colors = [
      'from-primary to-primary/80',
      'from-blue-500 to-blue-600',
      'from-amber-500 to-amber-600',
      'from-purple-500 to-purple-600',
      'from-rose-500 to-rose-600',
    ];
    return colors[index % colors.length];
  };

  const authorHref = localProp.isAnonymous ? null : `/profile/${localProp.author?.username || ''}`;
  const options: VoteOption[] = Array.isArray((localProp as any)?.options) ? (localProp as any).options : [];

  return (
    <Card className="animate-fade-in p-4 relative">
      {toast && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-foreground text-background rounded-lg shadow-lg text-sm animate-fade-in">
          {toast}
        </div>
      )}

      <div className="flex items-start justify-between mb-4">
        {authorHref ? (
          <Link href={authorHref} className="flex items-center gap-3">
            <Avatar
              userId={localProp.author?.id ?? null}
              src={localProp.author?.avatar}
              name={localProp.author?.displayName || 'User'}
              size="md"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground hover:underline">
                  {localProp.author?.displayName || 'User'}
                </span>
                {localProp.author?.isVerified && <span className="text-primary">✓</span>}
              </div>
              <span className="text-sm text-muted-foreground">{createdAgo}</span>
            </div>
          </Link>
        ) : (
          <div className="flex items-center gap-3 cursor-default">
            <Avatar src={null} name="Anonymous" size="md" />
            <div>
              <div className="font-semibold text-foreground">Anonymous</div>
              <span className="text-sm text-muted-foreground">{createdAgo}</span>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          {isActive ? (
            <span className="badge bg-primary/10 text-primary border border-primary/30 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {timeLeftLabel}
            </span>
          ) : (
            <span className="badge bg-muted text-muted-foreground flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              Closed
            </span>
          )}
        </div>
      </div>

      <Link href={`/propositions/${localProp.id}`}>
        <h3 className="text-lg font-semibold text-foreground mb-2 hover:text-primary transition-colors">
          {localProp.title}
        </h3>
        {!compact && (
          <RichTextRenderer
            content={displayContent}
            className="text-muted-foreground whitespace-pre-wrap mb-4 line-clamp-2 richtext-body feed-richtext"
            liftColorsInDark
          />
        )}
      </Link>

      {mediaSrc && (
        <div ref={mediaContainerRef} className="relative mb-4 rounded-xl overflow-hidden">
          {embed ? (
            <div className="w-full max-h-[350px] bg-[#040b08] flex items-center justify-center">
              <iframe
                src={isInView ? embed.src : 'about:blank'}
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
            <div className="w-full max-h-60 bg-[#040b08] rounded-xl overflow-hidden flex items-center justify-center">
              <img
                src={mediaSrc}
                alt="Proposition media"
                className="w-full h-full object-contain"
              />
            </div>
          )}

          {localProp.propositionCode && (
            <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
              <span
                className="w-[90%] text-center text-primary font-black tracking-widest uppercase drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)] select-none"
                style={{ fontSize: 'clamp(2rem, 6vw, 6rem)', lineHeight: '1.1' }}
              >
                {localProp.propositionCode}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="space-y-3 mb-4">
        {(options ?? []).map((option, index) => {
          const isSelected = (selectedOption ?? votedOptionId) === option.id;
          const showResults = hasVoted || !isActive;

          return (
            <button
              key={option.id}
              onClick={() => !hasVoted && isActive && handleVote(option.id)}
              disabled={!isAuthenticated || isVoting || hasVoted || !isActive}
              className={clsx(
                'w-full relative overflow-hidden rounded-xl transition-all duration-300',
                'border-2',
                isSelected
                  ? 'border-primary bg-primary/10'
                  : 'border-border hover:border-border/80 bg-muted/30',
                !hasVoted && isActive && isAuthenticated && 'hover:bg-muted/50 cursor-pointer',
                (hasVoted || !isActive || !isAuthenticated) && 'cursor-default'
              )}
            >
              {showResults && (
                <div
                  className={clsx(
                    'absolute left-0 top-0 bottom-0 bg-gradient-to-r opacity-20 transition-all duration-500',
                    getOptionColor(option, index)
                  )}
                  style={{ width: `${Math.max(0, Math.min(100, option.percentage || 0))}%` }}
                />
              )}

              <div className="relative flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-3">
                  {isSelected && <CheckCircle2 className="w-5 h-5 text-primary" />}
                  <span className={clsx('font-medium', isSelected ? 'text-primary' : 'text-foreground')}>
                    {option.text}
                  </span>
                </div>

                {showResults && (
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-muted-foreground">
                      {option.voteCount} vote{option.voteCount !== 1 ? 's' : ''}
                    </span>
                    <span className={clsx('font-semibold', isSelected ? 'text-primary' : 'text-foreground')}>
                      {(option.percentage ?? 0).toFixed(1)}%
                    </span>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {localProp.allowTextResponse && !hasVoted && isActive && (
        <div className="mb-4">
          <label className="block text-xs text-muted-foreground mb-2">
            Optional text response
          </label>
          <textarea
            value={textResponse}
            onChange={(e) => setTextResponse(e.target.value)}
            placeholder="Add a short response..."
            rows={3}
            className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>
      )}

      <div className="flex items-center justify-between pt-4 border-t border-border">
        <div className="flex items-center gap-1 sm:gap-3 flex-wrap">
          <button
            type="button"
            onClick={handleYay}
            disabled={isYaying}
            className={clsx(
              'flex items-center gap-2 px-3 py-2 rounded-xl transition-all duration-200',
              localProp.hasYayed
                ? 'bg-emerald-500/20 text-emerald-500 ring-1 ring-emerald-500/30'
                : 'text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-500',
              isYaying && 'opacity-60 cursor-not-allowed'
            )}
          >
            <ThumbsUp className={clsx('w-4 h-4', localProp.hasYayed && 'fill-current')} />
            <span className="text-sm font-medium">{Number(localProp.yayCount || 0)}</span>
          </button>

          <button
            type="button"
            onClick={handleNay}
            disabled={isNaying}
            className={clsx(
              'flex items-center gap-2 px-3 py-2 rounded-xl transition-all duration-200',
              localProp.hasNayed
                ? 'bg-rose-500/20 text-rose-500 ring-1 ring-rose-500/30'
                : 'text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500',
              isNaying && 'opacity-60 cursor-not-allowed'
            )}
          >
            <ThumbsDown className={clsx('w-4 h-4', localProp.hasNayed && 'fill-current')} />
            <span className="text-sm font-medium">{Number(localProp.nayCount || 0)}</span>
          </button>

          <div className="flex items-center gap-2 text-muted-foreground">
            <Users className="w-4 h-4" />
            <span className="text-sm">{localProp.totalVotes} votes</span>
          </div>

          <Link
            href={`/propositions/${localProp.id}`}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-all"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="text-sm">{localProp.commentCount}</span>
          </Link>
      

        <button
          type="button"
          onClick={handleShare}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-all"
        >
          <Share2 className="w-4 h-4" />
          <span className="text-sm">Share</span>
        </button>
        </div>

        {!hasVoted && isActive && isAuthenticated && (
          <span className="text-sm text-primary">Click an option to vote</span>
        )}
        {hasVoted && (
          <span className="text-sm text-primary flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4" />
            Voted
          </span>
        )}
      </div>

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        itemTitle={localProp.title || 'Proposition'}
        itemUrl={`${typeof window !== 'undefined' ? window.location.origin : ''}/propositions/${encodeURIComponent(localProp.id)}`}
      />
    </Card>
  );
}
