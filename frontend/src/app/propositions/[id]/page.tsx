'use client';

import { useEffect, useState } from 'react';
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
      const response = await propositions.vote(proposition.id, optionId);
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

          {/* Media (same logic as PropositionCard) */}
{(() => {
  const mediaUrls = proposition.mediaUrls ?? [];
  const firstMedia = mediaUrls[0];
  const apiOrigin = API_URL.replace(/\/api\/v1$/, '');
  const mediaSrc = firstMedia
    ? firstMedia.startsWith('http') || firstMedia.startsWith('data:')
      ? firstMedia
      : `${apiOrigin}${firstMedia.startsWith('/') ? '' : '/'}${firstMedia}`
    : null;

  if (!mediaSrc) return null;

  return (
    <div className="relative mb-6 rounded-xl overflow-hidden">
      <img
        src={mediaSrc}
        alt="Proposition media"
        className="w-full max-h-[250px] object-cover"
      />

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
  );
})()}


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

            <button className="flex items-center gap-2 px-4 py-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted">
              <Share2 className="w-5 h-5" />
              <span>Share</span>
            </button>
          </div>
        </Card>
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
