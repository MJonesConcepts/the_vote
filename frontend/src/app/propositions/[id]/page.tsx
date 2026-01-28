'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { formatDistanceToNow, differenceInDays, differenceInHours, format } from 'date-fns';
import { clsx } from 'clsx';
import {
  ArrowLeft,
  ThumbsUp,
  ThumbsDown,
  MessageCircle,
  Share2,
  Vote,
  Clock,
  Users,
  CheckCircle2,
  Send,
  Trophy,
  AlertCircle,
} from 'lucide-react';

import { Card, Button, Avatar } from '@/components/ui';
import { propositions, type Proposition, type VoteOption, type Comment, API_URL } from '@/lib/api';
import ShareDialog from '@/components/share/ShareDialog';
import { useAuthStore } from '@/store/auth';

export default function PropositionDetailPage() {
  const params = useParams();
  const router = useRouter();
  const propositionId = params.id as string;
  const { user, isAuthenticated } = useAuthStore();

  const [proposition, setProposition] = useState<Proposition | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isVoting, setIsVoting] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [textResponse, setTextResponse] = useState('');
  const [isInView, setIsInView] = useState(true);
  const mediaContainerRef = useRef<HTMLDivElement | null>(null);
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    const loadProposition = async () => {
      try {
        setIsLoading(true);
        const [propRes, commentsRes] = await Promise.all([
          propositions.getById(propositionId),
          propositions.getComments(propositionId),
        ]);
        setProposition(propRes.data);
        setComments(commentsRes.data);
      } catch (error) {
        console.error('Failed to load proposition:', error);
        router.push('/404');
      } finally {
        setIsLoading(false);
      }
    };

    loadProposition();
  }, [propositionId, router]);

  const handleVote = async (optionId: string) => {
    if (!proposition || !isAuthenticated || isVoting || proposition.hasVoted) return;

    setIsVoting(true);

    try {
      const response = await propositions.vote(
        proposition.id,
        optionId,
        textResponse.trim() || undefined
      );
      setProposition((p) =>
        p
          ? {
              ...p,
              options: response.data.options,
              totalVotes: response.data.totalVotes,
              hasVoted: true,
              userVoteOptionId: optionId,
            }
          : p
      );
      setTextResponse('');
    } catch (error) {
      console.error('Failed to vote:', error);
    } finally {
      setIsVoting(false);
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !isAuthenticated || isSubmitting) return;

    setIsSubmitting(true);

    try {
      const response = await propositions.createComment(propositionId, newComment.trim());
      setComments((prev) => [response.data, ...prev]);
      setProposition((p) => (p ? { ...p, commentCount: (p.commentCount ?? 0) + 1 } : p));
      setNewComment('');
    } catch (error) {
      console.error('Failed to comment:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleShare = async () => {
    if (typeof window === 'undefined' || !proposition) return;
    setShareOpen(true);
  };

  const mediaUrls = Array.isArray(proposition?.mediaUrls) ? proposition?.mediaUrls : [];
  const mediaTypes = Array.isArray(proposition?.mediaTypes) ? proposition?.mediaTypes : [];
  const firstMedia = mediaUrls[0] ?? null;
  const firstMediaType = mediaTypes[0];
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

  if (isLoading) {
    return (
      <div className="h-full overflow-y-auto">
        <Card className="animate-pulse">
          <div className="h-8 w-3/4 bg-muted rounded mb-4" />
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-muted" />
            <div className="h-4 w-32 bg-muted rounded" />
          </div>
          <div className="space-y-3 mb-6">
            <div className="h-12 w-full bg-muted rounded-xl" />
            <div className="h-12 w-full bg-muted rounded-xl" />
            <div className="h-12 w-full bg-muted rounded-xl" />
          </div>
        </Card>
      </div>
    );
  }

  if (!proposition) {
    return (
      <div className="h-full overflow-y-auto">
        <Card className="text-center py-12">
          <p className="text-muted-foreground">Proposition not found</p>
          <Link href="/propositions">
            <Button variant="secondary" className="mt-4">
              Back to Propositions
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  const isActive = proposition.status === 'VOTING';
  const hasVoted = !!proposition.hasVoted;
  const votedOptionId = proposition.userVoteOptionId ?? null;

  const endDate = proposition.votingEndsAt ? new Date(proposition.votingEndsAt) : null;
  const daysLeft = endDate ? differenceInDays(endDate, new Date()) : 0;
  const hoursLeft = endDate ? differenceInHours(endDate, new Date()) : 0;

  const getTimeLeft = () => {
    if (daysLeft > 0) return `${daysLeft} day${daysLeft !== 1 ? 's' : ''} left`;
    if (hoursLeft > 0) return `${hoursLeft} hour${hoursLeft !== 1 ? 's' : ''} left`;
    return 'Ending soon';
  };

  const winningOption =
    proposition.options?.length
      ? proposition.options.reduce((prev, cur) => (cur.voteCount > prev.voteCount ? cur : prev))
      : null;

  const showWinnerBanner = !isActive && (proposition.totalVotes ?? 0) > 0 && !!winningOption;

  return (
    <div className="h-full overflow-y-auto scrollbar-hide">
      <div className="space-y-6">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-all"
        >
          <ArrowLeft className="w-5 h-5" />
          Back
        </button>

        {showWinnerBanner && (
          <Card className="bg-gradient-to-r from-primary/20 to-accent/20 border-primary/30">
            <div className="flex items-center gap-4">
              <Trophy className="w-10 h-10 text-yay" />
              <div>
                <h3 className="font-semibold text-foreground mb-1">Voting has ended</h3>
                <p className="text-muted-foreground">
                  <span className="text-primary font-semibold">{winningOption?.text}</span> won with{' '}
                  {winningOption?.percentage.toFixed(1)}% of the votes
                </p>
              </div>
            </div>
          </Card>
        )}

        <Card>
          <div className="flex items-center justify-between mb-4">
            <span className="badge bg-primary/10 text-primary border border-primary/30 flex items-center gap-1">
              <Vote className="w-3 h-3" />
              Proposition
            </span>
            {isActive ? (
              <span className="badge bg-yay/20 text-yay flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {getTimeLeft()}
              </span>
            ) : (
              <span className="badge bg-muted text-muted-foreground flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                Closed
              </span>
            )}
          </div>

          <h1 className="text-2xl font-display font-bold text-foreground mb-4">
            {proposition.title}
          </h1>

          {/* Media */}
          {mediaSrc && (
            <div ref={mediaContainerRef} className="relative mb-6 rounded-xl overflow-hidden">
              {embed ? (
                <div className="w-full max-h-[350px] bg-black flex items-center justify-center">
                  <iframe
                    src={isInView ? embed.src : 'about:blank'}
                    className="w-full h-[350px]"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    title="Embedded media"
                  />
                </div>
              ) : isVideo ? (
                <div className="w-full max-h-[350px] bg-black flex items-center justify-center">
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
                <img
                  src={mediaSrc}
                  alt="Proposition media"
                  className="w-full max-h-[250px] object-cover"
                />
              )}

              {!!proposition.propositionCode && (
                <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
                  <span
                    className=" text-center text-primary font-black tracking-widest uppercase drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)] select-none"
                    style={{ fontSize: 'clamp(2rem, 6vw, 6rem)', lineHeight: '1.1' }}
                  >
                    {proposition.propositionCode}
                  </span>
                </div>
              )}
            </div>
          )}


          {proposition.allowTextResponse && !hasVoted && isActive && (
            <div className="mb-6">
              <label className="block text-sm font-medium text-foreground mb-2">
                Optional text response
              </label>
              <textarea
                value={textResponse}
                onChange={(e) => setTextResponse(e.target.value)}
                placeholder="Add a short response..."
                rows={3}
                className="w-full rounded-xl border border-border bg-input px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>
          )}

          {/* Voting Options */}
          <div className="space-y-3 mb-6">
            {proposition.options?.map((option, index) => {
              const isSelected = votedOptionId === option.id;
              const showResults = hasVoted || !isActive;

              return (
                <button
                  key={option.id}
                  onClick={() => handleVote(option.id)}
                  disabled={!isAuthenticated || isVoting || hasVoted || !isActive}
                  className={clsx(
                    'w-full relative overflow-hidden rounded-xl transition-all duration-300 border-2',
                    isSelected ? 'border-primary bg-primary/10' : 'border-border bg-muted/30'
                  )}
                >
                  {showResults && (
                    <div
                      className="absolute left-0 top-0 bottom-0 bg-primary/20"
                      style={{ width: `${option.percentage}%` }}
                    />
                  )}

                  <div className="relative flex items-center justify-between px-5 py-4">
                    <div className="flex items-center gap-3">
                      {isSelected && <CheckCircle2 className="w-5 h-5 text-primary" />}
                      <span className="font-medium text-lg">{option.text}</span>
                    </div>

                    {showResults && (
                      <div className="flex items-center gap-4">
                        <span className="text-muted-foreground">
                          {option.voteCount} vote{option.voteCount !== 1 ? 's' : ''}
                        </span>
                        <span className="font-bold text-lg">{option.percentage.toFixed(1)}%</span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Actions (left as-is; you can wire yay/nay later) */}
          <div className="flex items-center gap-2">
            <button disabled={!isAuthenticated} className={clsx('yay-btn', proposition.hasYayed && 'active')}>
              <ThumbsUp className={clsx('w-5 h-5', proposition.hasYayed && 'fill-current')} />
              <span>Yay ({proposition.yayCount})</span>
            </button>

            <button disabled={!isAuthenticated} className={clsx('nay-btn', proposition.hasNayed && 'active')}>
              <ThumbsDown className={clsx('w-5 h-5', proposition.hasNayed && 'fill-current')} />
              <span>Nay ({proposition.nayCount})</span>
            </button>

            <button
              onClick={handleShare}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted"
            >
              <Share2 className="w-5 h-5" />
              <span>Share</span>
            </button>
          </div>
        </Card>

        <ShareDialog
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          itemTitle={proposition?.title || 'Proposition'}
          itemUrl={`${typeof window !== 'undefined' ? window.location.origin : ''}/propositions/${encodeURIComponent(proposition?.id ?? '')}`}
        />
        {/* Comment form */}
        {isAuthenticated && (
          <Card>
            <form onSubmit={handleComment} className="flex items-start gap-3">
              <Avatar src={user?.avatar} name={user?.displayName || 'User'} size="md" />
              <div className="flex-1">
                <textarea
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Share your thoughts on this proposition..."
                  rows={2}
                  className="input-field resize-none mb-3"
                />
                <div className="flex justify-end">
                  <Button type="submit" size="sm" isLoading={isSubmitting}>
                    <Send className="w-4 h-4 mr-2" />
                    Comment
                  </Button>
                </div>
              </div>
            </form>
          </Card>
        )}

      {/* Comments */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <MessageCircle className="w-5 h-5" />
          Comments ({comments.length})
        </h2>

        {comments.length === 0 ? (
          <Card className="text-center py-8">
            <p className="text-muted-foreground">No comments yet. Share your thoughts!</p>
          </Card>
        ) : (
          comments.map((comment) => (
            <Card key={comment.id}>
              <div className="flex items-start gap-3">
                <Link href={`/profile/${comment.author.username}`}>
                  <Avatar
                    src={comment.author.avatar}
                    name={comment.author.displayName}
                    size="md"
                  />
                </Link>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <Link
                      href={`/profile/${comment.author.username}`}
                      className="font-semibold text-foreground hover:underline"
                    >
                      {comment.isAnonymous ? 'Anonymous' : comment.author.displayName}
                    </Link>
                    <span className="text-sm text-muted-foreground">
                      {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
                    </span>
                  </div>
                  <p className="text-muted-foreground whitespace-pre-wrap">
                    {comment.content}
                  </p>
                  <div className="flex items-center gap-4 mt-2">
                    <button className="flex items-center gap-1 text-sm text-muted-foreground hover:text-yay">
                      <ThumbsUp className="w-4 h-4" />
                      {comment.yayCount}
                    </button>
                    <button className="flex items-center gap-1 text-sm text-muted-foreground hover:text-nay">
                      <ThumbsDown className="w-4 h-4" />
                      {comment.nayCount}
                    </button>
                    <button className="text-sm text-muted-foreground hover:text-muted-foreground">
                      Reply
                    </button>
                  </div>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      </div>
    </div>
  );
}
