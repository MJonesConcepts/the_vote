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
import { propositions, type Proposition, type VoteOption, type Comment } from '@/lib/api';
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
    if (!proposition || !isAuthenticated || isVoting || proposition.userVote) return;

    setIsVoting(true);

    try {
      const response = await propositions.vote(proposition.id, optionId);
      setProposition((p) =>
        p && {
          ...p,
          options: response.data.options,
          totalVotes: response.data.totalVotes,
          userVote: { optionId, isAnonymous: false },
        }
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
      setProposition((p) => p && { ...p, commentCount: p.commentCount + 1 });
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
  const hasVoted = !!proposition.userVote;
  const endDate = new Date(proposition.votingEndsAt);
  const daysLeft = differenceInDays(endDate, new Date());
  const hoursLeft = differenceInHours(endDate, new Date());

  const getTimeLeft = () => {
    if (daysLeft > 0) return `${daysLeft} day${daysLeft !== 1 ? 's' : ''} left`;
    if (hoursLeft > 0) return `${hoursLeft} hour${hoursLeft !== 1 ? 's' : ''} left`;
    return 'Ending soon';
  };

  const getWinningOption = (): VoteOption | null => {
    if (proposition.options.length === 0) return null;
    return proposition.options.reduce((prev, current) =>
      current.voteCount > prev.voteCount ? current : prev
    );
  };

  const winningOption = getWinningOption();

  const getOptionColor = (index: number) => {
    const colors = [
      'from-vote-500 to-vote-600',
      'from-blue-500 to-blue-600',
      'from-amber-500 to-amber-600',
      'from-purple-500 to-purple-600',
      'from-rose-500 to-rose-600',
    ];
    return colors[index % colors.length];
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="space-y-6">
        {/* Back button */}
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-all"
        >
          <ArrowLeft className="w-5 h-5" />
          Back
        </button>

        {/* Status Banner */}
        {!isActive && proposition.result && (
          <Card className="bg-gradient-to-r from-primary/20 to-accent/20 border-primary/30">
            <div className="flex items-center gap-4">
              <Trophy className="w-10 h-10 text-yay" />
              <div>
                <h3 className="font-semibold text-foreground mb-1">Voting has ended</h3>
                <p className="text-muted-foreground">
                  <span className="text-primary font-semibold">{winningOption?.text}</span> won
                  with {winningOption?.percentage.toFixed(1)}% of the votes
                </p>
              </div>
            </div>
          </Card>
        )}

        {/* Proposition */}
        <Card>
          {/* Badge & Status */}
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

          {/* Title */}
          <h1 className="text-2xl font-display font-bold text-foreground mb-4">
            {proposition.title}
          </h1>

          {/* Author */}
          <Link
            href={`/profile/${proposition.author.username}`}
            className="flex items-center gap-3 mb-6"
          >
            <Avatar
              src={proposition.author.avatar}
              name={proposition.author.displayName}
              size="md"
            />
            <div>
              <span className="font-medium text-foreground hover:underline">
                {proposition.isAnonymous ? 'Anonymous' : proposition.author.displayName}
              </span>
              <div className="text-sm text-muted-foreground">
                {formatDistanceToNow(new Date(proposition.createdAt), { addSuffix: true })}
              </div>
            </div>
          </Link>

          {/* Content */}
          <p className="text-muted-foreground whitespace-pre-wrap mb-6 text-lg leading-relaxed">
            {proposition.content}
          </p>

          {/* Category & Tags */}
          <div className="flex flex-wrap gap-2 mb-6">
            <span className="badge bg-muted text-muted-foreground">{proposition.category}</span>
            {proposition.tags?.map((tag) => (
              <Link
                key={tag}
                href={`/feed/hashtag/${tag}`}
                className="badge bg-muted text-muted-foreground hover:text-primary"
              >
                #{tag}
              </Link>
            ))}
          </div>

          {/* Voting Options */}
          <div className="space-y-3 mb-6">
            <h3 className="font-semibold text-foreground flex items-center gap-2">
              <Vote className="w-5 h-5" />
              {isActive && !hasVoted ? 'Cast Your Vote' : 'Results'}
            </h3>

            {proposition.options.map((option, index) => {
              const isSelected = proposition.userVote?.optionId === option.id;
              const isWinner = !isActive && winningOption?.id === option.id;
              const showResults = hasVoted || !isActive;

              return (
                <button
                  key={option.id}
                  onClick={() => handleVote(option.id)}
                  disabled={!isAuthenticated || isVoting || hasVoted || !isActive}
                  className={clsx(
                    'w-full relative overflow-hidden rounded-xl transition-all duration-300',
                    'border-2',
                    isSelected
                      ? 'border-primary bg-primary/10'
                      : isWinner
                      ? 'border-yay bg-yay/10'
                      : 'border-border hover:border-border bg-muted/30',
                    !hasVoted && isActive && isAuthenticated && 'hover:bg-muted cursor-pointer',
                    (hasVoted || !isActive || !isAuthenticated) && 'cursor-default'
                  )}
                >
                  {/* Progress bar */}
                  {showResults && (
                    <div
                      className={clsx(
                        'absolute inset-0 bg-gradient-to-r transition-all duration-700',
                        isWinner ? 'opacity-30' : 'opacity-20',
                        getOptionColor(index)
                      )}
                      style={{ width: `${option.percentage}%` }}
                    />
                  )}

                  <div className="relative flex items-center justify-between px-5 py-4">
                    <div className="flex items-center gap-3">
                      {isSelected && (
                        <CheckCircle2 className="w-5 h-5 text-primary" />
                      )}
                      {isWinner && !isSelected && (
                        <Trophy className="w-5 h-5 text-yay" />
                      )}
                      <span
                        className={clsx(
                          'font-medium text-lg',
                          isSelected ? 'text-primary' : isWinner ? 'text-yay' : 'text-foreground'
                        )}
                      >
                        {option.text}
                      </span>
                    </div>

                    {showResults && (
                      <div className="flex items-center gap-4">
                        <span className="text-muted-foreground">
                          {option.voteCount} vote{option.voteCount !== 1 ? 's' : ''}
                        </span>
                        <span
                          className={clsx(
                            'font-bold text-lg',
                            isSelected ? 'text-primary' : isWinner ? 'text-yay' : 'text-muted-foreground'
                          )}
                        >
                          {option.percentage.toFixed(1)}%
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}

            {isActive && !isAuthenticated && (
              <div className="flex items-center gap-2 text-muted-foreground text-sm mt-2">
                <AlertCircle className="w-4 h-4" />
                <span>
                  <Link href="/auth/login" className="text-primary hover:underline">
                    Sign in
                  </Link>{' '}
                  to cast your vote
                </span>
              </div>
            )}
          </div>

          {/* Stats */}
          <div className="flex items-center gap-6 py-4 border-y border-border mb-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <Users className="w-4 h-4" />
              {proposition.totalVotes} votes
            </span>
            <span>{proposition.yayCount} Yays</span>
            <span>{proposition.nayCount} Nays</span>
            <span>{proposition.commentCount} Comments</span>
            <span>{proposition.viewCount} Views</span>
          </div>

          {/* Voting period */}
          <div className="text-sm text-muted-foreground mb-4">
            Voting {isActive ? 'ends' : 'ended'} on{' '}
            {format(endDate, 'MMMM d, yyyy')} at {format(endDate, 'h:mm a')}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <button
              disabled={!isAuthenticated}
              className={clsx('yay-btn', proposition.hasYayed && 'active')}
            >
              <ThumbsUp className={clsx('w-5 h-5', proposition.hasYayed && 'fill-current')} />
              <span>Yay ({proposition.yayCount})</span>
            </button>

            <button
              disabled={!isAuthenticated}
              className={clsx('nay-btn', proposition.hasNayed && 'active')}
            >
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
                    <p className="text-muted-foreground whitespace-pre-wrap">{comment.content}</p>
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
