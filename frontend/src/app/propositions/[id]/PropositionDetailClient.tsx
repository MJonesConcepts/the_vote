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
import { propositions, type Proposition, type VoteOption, type Comment } from '@/lib/api';
import ShareDialog from '@/components/share/ShareDialog';
import { useAuthStore } from '@/store/auth';
import RichTextRenderer from '@/components/richtext/RichTextRenderer';

export default function PropositionDetailClient() {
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
  const [shareOpen, setShareOpen] = useState(false);

  const responseInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!propositionId) return;

    const load = async () => {
      try {
        setIsLoading(true);

        const propositionRes = await propositions.getById(propositionId);
        setProposition(propositionRes.data ?? null);

        try {
          const commentsRes = await propositions.getComments(propositionId);
          setComments(Array.isArray(commentsRes.data) ? commentsRes.data : []);
        } catch (e) {
          console.warn('Comments failed to load (non-fatal):', e);
          setComments([]);
        }
      } catch (error) {
        console.error('Failed to load proposition:', error);
        router.push('/404');
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [propositionId, router]);

  const canVote =
    proposition?.status === 'VOTING' &&
    (proposition?.allowTextResponse || (proposition?.options?.length ?? 0) > 0);

  const isVotingClosed = proposition?.status === 'CLOSED' || proposition?.status === 'ENDED';

  const getTimeLeft = () => {
    if (!proposition?.votingEndsAt) return 'N/A';
    const endsAt = new Date(proposition.votingEndsAt);
    const now = new Date();
    const diffDays = differenceInDays(endsAt, now);
    const diffHours = differenceInHours(endsAt, now) % 24;

    if (diffDays <= 0 && diffHours <= 0) return 'Ended';
    if (diffDays <= 0) return `${diffHours}h`;
    return `${diffDays}d ${diffHours}h`;
  };

  const handleVote = async (optionId?: string) => {
    if (!proposition) return;
    if (!isAuthenticated) return;
    if (isVoting) return;
    if (!canVote) return;

    setIsVoting(true);

    try {
      if (optionId) {
        await propositions.vote(proposition.id, optionId);
      } else if (textResponse.trim()) {
        await propositions.vote(proposition.id, undefined, textResponse.trim());
        setTextResponse('');
      }

      const refreshed = await propositions.getById(proposition.id);
      setProposition(refreshed.data ?? null);
    } catch (error) {
      console.error('Failed to vote:', error);
    } finally {
      setIsVoting(false);
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propositionId) return;
    if (!newComment.trim()) return;
    if (!isAuthenticated) return;
    if (isSubmitting) return;

    setIsSubmitting(true);

    try {
      const response = await propositions.createComment(propositionId, newComment.trim());
      const created = response?.data;
      if (created) {
        setComments((prev) => [created, ...prev]);
        setNewComment('');
      }
    } catch (error) {
      console.error('Failed to comment:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const author = proposition?.author;
  const authorAvatar = author?.avatar ?? undefined;
  const authorName = author?.displayName || author?.username || 'Anonymous';
  const authorUsername = author?.username ? `@${author.username}` : '';
  const createdAt = proposition?.createdAt ? new Date(proposition.createdAt) : null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/propositions"
          className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to propositions
        </Link>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setShareOpen(true)}>
            <Share2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <Card className="p-6 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <Avatar userId={author?.id ?? null} src={authorAvatar} name={authorName} />
            <div>
              <div className="font-semibold text-foreground">{authorName}</div>
              <div className="text-sm text-muted-foreground">{authorUsername}</div>
            </div>
          </div>

          {createdAt && (
            <div className="text-sm text-muted-foreground">
              {formatDistanceToNow(createdAt, { addSuffix: true })}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h1 className="text-2xl font-display font-bold text-foreground">{proposition?.title}</h1>
          <RichTextRenderer
            content={proposition?.content}
            className="text-muted-foreground richtext-body detail-richtext"
            liftColorsInDark
          />
        </div>

        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4" />
            <span>{getTimeLeft()}</span>
          </div>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4" />
            <span>{proposition?.totalVotes ?? 0} votes</span>
          </div>
        </div>

        {canVote && proposition?.options?.length ? (
          <div className="space-y-3">
            {proposition.options.map((option: VoteOption) => {
              const isSelected = proposition.userVoteOptionId === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleVote(option.id)}
                  disabled={isVoting}
                  className={clsx(
                    'w-full text-left px-4 py-3 rounded-xl border transition-all',
                    isSelected
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:bg-muted/40'
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-primary" />}
                      <span className="font-medium text-foreground">{option.text}</span>
                    </div>
                    <span className="text-sm text-muted-foreground">{option.voteCount ?? 0}</span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : null}

        {canVote && proposition?.allowTextResponse ? (
          <div className="space-y-3">
            <textarea
              ref={responseInputRef}
              rows={3}
              value={textResponse}
              onChange={(e) => setTextResponse(e.target.value)}
              placeholder="Share your thoughts..."
              className="w-full rounded-xl border border-border bg-muted/40 p-3 text-sm text-foreground outline-none"
            />
            <Button onClick={() => handleVote()} disabled={isVoting || !textResponse.trim()}>
              <Send className="w-4 h-4" />
              Submit response
            </Button>
          </div>
        ) : null}

        {isVotingClosed && (
          <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>Voting has ended.</span>
            </div>
          </div>
        )}
      </Card>

      <Card className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-muted-foreground" />
            <h2 className="font-semibold">Comments</h2>
          </div>
          <div className="text-sm text-muted-foreground">{comments.length} total</div>
        </div>

        {isAuthenticated && (
          <form onSubmit={handleComment} className="flex items-center gap-2">
            <input
              type="text"
              className="flex-1 px-3 py-2 rounded-xl bg-muted text-foreground outline-none"
              placeholder="Add a comment..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              disabled={isSubmitting}
            />
            <Button type="submit" size="sm" disabled={isSubmitting}>
              <Send className="w-4 h-4" />
            </Button>
          </form>
        )}

        <div className="space-y-4">
          {comments.map((comment) => {
            const commentAuthor = comment.author;
            const commentName =
              commentAuthor?.displayName || commentAuthor?.username || 'Anonymous';
            const commentAvatar = commentAuthor?.avatar ?? undefined;
            const commentDate = comment.createdAt ? new Date(comment.createdAt) : null;

            return (
              <div key={comment.id} className="flex items-start gap-3">
                <Avatar userId={(commentAuthor as any)?.id ?? null} src={commentAvatar} name={commentName} />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <div className="font-semibold text-foreground">{commentName}</div>
                    {commentDate && (
                      <div className="text-xs text-muted-foreground">
                        {formatDistanceToNow(commentDate, { addSuffix: true })}
                      </div>
                    )}
                  </div>
                  <div className="text-sm text-muted-foreground">{comment.content}</div>
                </div>
              </div>
            );
          })}

          {!comments.length && (
            <div className="text-sm text-muted-foreground">No comments yet.</div>
          )}
        </div>
      </Card>

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        itemTitle={proposition?.title || 'Proposition'}
        itemUrl={typeof window !== 'undefined' ? window.location.href : ''}
        enableExternal
        enableMemo
      />
    </div>
  );
}
