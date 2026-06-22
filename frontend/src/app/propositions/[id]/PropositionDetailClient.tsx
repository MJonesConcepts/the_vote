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
import { propositions, comments as commentsApi, type Proposition, type VoteOption, type Comment } from '@/lib/api';
import ShareDialog from '@/components/share/ShareDialog';
import { useAuthStore } from '@/store/auth';
import ExpandableText from '@/components/text/ExpandableText';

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
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [commentInteractions, setCommentInteractions] = useState<Record<string, { hasYayed: boolean; hasNayed: boolean; yayCount: number; nayCount: number }>>({});
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const isSuperuser = user?.role === 'SUPERUSER';

  const showError = (msg: string) => {
    setErrorToast(msg);
    setTimeout(() => setErrorToast(null), 4000);
  };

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

  const votedOptionId = proposition?.userVote?.optionId ?? proposition?.userVoteOptionId ?? null;
  const hasVoted = Boolean(proposition?.hasVoted || proposition?.userVote || votedOptionId);

  const canVote =
    proposition?.status === 'VOTING' &&
    !isSuperuser &&
    !hasVoted &&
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
    if (isSuperuser) return showError('Admin accounts can comment, but cannot vote.');
    if (isVoting) return;
    if (!canVote) return;

    setIsVoting(true);
    const previous = proposition;
    const responseText = textResponse;
    const previousTotal = Number(proposition.totalVotes || 0);
    const nextTotal = previousTotal + 1;
    const optimisticOptions = (proposition.options || []).map((option) => {
      const voteCount = Number(option.voteCount || 0) + (optionId && option.id === optionId ? 1 : 0);
      return {
        ...option,
        voteCount,
        percentage: nextTotal > 0 ? (voteCount / nextTotal) * 100 : 0,
      };
    });

    setProposition({
      ...proposition,
      options: optimisticOptions,
      totalVotes: nextTotal,
      hasVoted: true,
      userVoteOptionId: optionId,
      userVote: optionId ? ({ optionId, isAnonymous: false } as any) : proposition.userVote,
    });
    if (!optionId) setTextResponse('');

    try {
      const response = optionId
        ? await propositions.vote(proposition.id, optionId)
        : await propositions.vote(proposition.id, undefined, responseText.trim());

      setProposition((p) =>
        p
          ? {
              ...p,
              options: response.data.options.length > 0 ? response.data.options : p.options,
              totalVotes: response.data.totalVotes,
              hasVoted: true,
              userVoteOptionId: optionId,
              userVote: optionId ? ({ optionId, isAnonymous: false } as any) : p.userVote,
            }
          : p
      );
      if (responseText.trim()) setTextResponse('');
    } catch (error: any) {
      console.error('Failed to vote:', error);
      setProposition(previous);
      setTextResponse(responseText);
      showError(error?.message || error?.data?.message || 'Failed to record your vote');
    } finally {
      setIsVoting(false);
    }
  };

  const safeNum = (n: any) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

  const getCommentState = (c: Comment) => {
    const override = commentInteractions[c.id];
    return {
      hasYayed: override?.hasYayed ?? !!(c as any).hasYayed,
      hasNayed: override?.hasNayed ?? !!(c as any).hasNayed,
      yayCount: override?.yayCount ?? safeNum(c.yayCount),
      nayCount: override?.nayCount ?? safeNum(c.nayCount),
    };
  };

  const handleCommentYay = async (c: Comment) => {
    if (!isAuthenticated) return;
    const state = getCommentState(c);
    const wasYayed = state.hasYayed;
    const wasNayed = state.hasNayed;
    setCommentInteractions((prev) => ({
      ...prev,
      [c.id]: { hasYayed: !wasYayed, hasNayed: false, yayCount: Math.max(0, state.yayCount + (wasYayed ? -1 : 1)), nayCount: Math.max(0, state.nayCount + (wasNayed ? -1 : 0)) },
    }));
    try {
      if (wasYayed) await commentsApi.removeYay(c.id);
      else await commentsApi.yay(c.id);
    } catch (err: any) {
      setCommentInteractions((prev) => ({ ...prev, [c.id]: { hasYayed: wasYayed, hasNayed: wasNayed, yayCount: state.yayCount, nayCount: state.nayCount } }));
      showError(err?.message || 'Failed to react to comment');
    }
  };

  const handleCommentNay = async (c: Comment) => {
    if (!isAuthenticated) return;
    const state = getCommentState(c);
    const wasYayed = state.hasYayed;
    const wasNayed = state.hasNayed;
    setCommentInteractions((prev) => ({
      ...prev,
      [c.id]: { hasNayed: !wasNayed, hasYayed: false, nayCount: Math.max(0, state.nayCount + (wasNayed ? -1 : 1)), yayCount: Math.max(0, state.yayCount + (wasYayed ? -1 : 0)) },
    }));
    try {
      if (wasNayed) await commentsApi.removeNay(c.id);
      else await commentsApi.nay(c.id);
    } catch (err: any) {
      setCommentInteractions((prev) => ({ ...prev, [c.id]: { hasYayed: wasYayed, hasNayed: wasNayed, yayCount: state.yayCount, nayCount: state.nayCount } }));
      showError(err?.message || 'Failed to react to comment');
    }
  };

  const handleReplySubmit = async (parentId: string) => {
    const content = replyText.trim();
    if (!content || isSubmittingReply || !isAuthenticated || !propositionId) return;
    setIsSubmittingReply(true);
    try {
      const res = await propositions.createComment(propositionId, content, parentId);
      const created = res.data;
      setComments((prev) =>
        prev.map((c) =>
          c.id === parentId
            ? { ...c, replies: [...(c.replies ?? []), created], replyCount: safeNum(c.replyCount) + 1 }
            : c
        )
      );
      setExpandedReplies((prev) => new Set(prev).add(parentId));
      setReplyText('');
      setReplyingToId(null);
    } catch (error: any) {
      console.error('Failed to reply:', error);
      showError(error?.message || 'Failed to post reply');
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propositionId) return;
    if (!newComment.trim()) return;
    if (!isAuthenticated) return;
    if (isSubmitting) return;

    const content = newComment.trim();
    const tempId = `temp-${Date.now()}`;
    const optimistic: Comment = {
      id: tempId,
      content,
      createdAt: new Date().toISOString(),
      yayCount: 0,
      nayCount: 0,
      replyCount: 0,
      hasYayed: false,
      hasNayed: false,
      replies: [],
      author: {
        id: user?.id || 'me',
        username: user?.username || 'you',
        displayName: user?.displayName || user?.username || 'You',
        avatar: user?.avatar,
      },
    };

    setIsSubmitting(true);
    setNewComment('');
    setComments((prev) => [optimistic, ...prev]);

    try {
      const response = await propositions.createComment(propositionId, content);
      const created = response?.data;
      if (created) {
        setComments((prev) => prev.map((comment) => (comment.id === tempId ? created : comment)));
      }
    } catch (error: any) {
      console.error('Failed to comment:', error);
      setComments((prev) => prev.filter((comment) => comment.id !== tempId));
      setNewComment(content);
      showError(error?.message || 'Failed to post comment');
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
    <div className="space-y-6 relative">
      {errorToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-destructive text-destructive-foreground rounded-lg shadow-lg text-sm">
          {errorToast}
        </div>
      )}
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
          <Link href={author?.username ? `/profile/${encodeURIComponent(author.username)}` : '#'} className="flex items-center gap-3 hover:opacity-80 transition-opacity">
            <Avatar userId={author?.id ?? null} src={authorAvatar} name={authorName} />
            <div>
              <div className="font-semibold text-foreground">{authorName}</div>
              <div className="text-sm text-muted-foreground">{authorUsername}</div>
            </div>
          </Link>

          {createdAt && (
            <div className="text-sm text-muted-foreground">
              {formatDistanceToNow(createdAt, { addSuffix: true })}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h1 className="text-2xl font-display font-bold text-foreground">{proposition?.title}</h1>
          <p className="text-muted-foreground">
            <ExpandableText text={proposition?.content} />
          </p>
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
              const isSelected = votedOptionId === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleVote(option.id)}
                  disabled={isVoting || hasVoted || isSuperuser}
                  className={clsx(
                    'w-full text-left px-4 py-3 rounded-xl border transition-all',
                    isSelected
                      ? 'border-[#30AD08] bg-[#30AD08]/10'
                      : 'border-border hover:bg-muted/40'
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#F2AF0D]" />}
                      <span className={clsx('font-medium', isSelected ? 'text-[#F2AF0D]' : 'text-foreground')}>
                        {option.text}
                      </span>
                    </div>
                    <span className={clsx('text-sm', isSelected ? 'text-[#F2AF0D]' : 'text-muted-foreground')}>
                      {option.voteCount ?? 0}
                    </span>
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
            <Button onClick={() => handleVote()} disabled={isVoting || isSuperuser || !textResponse.trim()}>
              <Send className="w-4 h-4" />
              Submit response
            </Button>
          </div>
        ) : null}

        {isSuperuser && proposition?.status === 'VOTING' && (
          <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
            Admin may comment and reply, but cannot vote.
          </div>
        )}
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

            const cs = getCommentState(comment);
            return (
              <div key={comment.id} className="flex items-start gap-3">
                {commentAuthor?.username ? (
                  <Link href={`/profile/${encodeURIComponent(commentAuthor.username)}`} className="shrink-0 hover:opacity-80 transition-opacity">
                    <Avatar userId={(commentAuthor as any)?.id ?? null} src={commentAvatar} name={commentName} />
                  </Link>
                ) : (
                  <Avatar userId={(commentAuthor as any)?.id ?? null} src={commentAvatar} name={commentName} />
                )}
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    {commentAuthor?.username ? (
                      <Link href={`/profile/${encodeURIComponent(commentAuthor.username)}`} className="font-semibold text-foreground hover:underline">{commentName}</Link>
                    ) : (
                      <div className="font-semibold text-foreground">{commentName}</div>
                    )}
                    {commentDate && (
                      <div className="text-xs text-muted-foreground">
                        {formatDistanceToNow(commentDate, { addSuffix: true })}
                      </div>
                    )}
                  </div>
                  <div className="text-sm text-muted-foreground"><ExpandableText text={comment.content} /></div>
                  <div className="flex items-center gap-4 mt-1">
                    <button onClick={() => handleCommentYay(comment)} className={clsx('flex items-center gap-1 text-sm hover:text-accent transition-colors', cs.hasYayed ? 'text-accent' : 'text-muted-foreground')}>
                      <ThumbsUp className="w-3.5 h-3.5" />{cs.yayCount}
                    </button>
                    <button onClick={() => handleCommentNay(comment)} className={clsx('flex items-center gap-1 text-sm hover:text-foreground transition-colors', cs.hasNayed ? 'text-foreground' : 'text-muted-foreground')}>
                      <ThumbsDown className="w-3.5 h-3.5" />{cs.nayCount}
                    </button>
                    <button onClick={() => { setReplyingToId((prev) => (prev === comment.id ? null : comment.id)); setReplyText(''); }} className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                      Reply
                    </button>
                  </div>

                  {(() => {
                    const replyCount = safeNum(comment.replyCount) || (comment.replies?.length ?? 0);
                    const isExpanded = expandedReplies.has(comment.id);
                    return replyCount > 0 ? (
                      <button onClick={() => setExpandedReplies((prev) => { const next = new Set(prev); next.has(comment.id) ? next.delete(comment.id) : next.add(comment.id); return next; })} className="mt-1 text-xs text-primary hover:underline">
                        {isExpanded ? 'Hide replies' : `${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}`}
                      </button>
                    ) : null;
                  })()}

                  {expandedReplies.has(comment.id) && (comment.replies ?? []).length > 0 && (
                    <div className="mt-2 ml-5 border-l-2 border-border pl-3 space-y-3">
                      {(comment.replies ?? []).map((reply) => {
                        const rUser = reply.author;
                        const rName = reply.isAnonymous ? 'Anonymous' : rUser?.displayName || 'User';
                        const rDate = reply.createdAt ? new Date(reply.createdAt) : null;
                        const rs = getCommentState(reply);
                        return (
                          <div key={reply.id} className="flex items-start gap-2">
                            {!reply.isAnonymous && rUser?.username ? (
                              <Link href={`/profile/${encodeURIComponent(rUser.username)}`} className="shrink-0 hover:opacity-80 transition-opacity">
                                <Avatar userId={rUser?.id ?? null} src={rUser?.avatar} name={rName} size="sm" />
                              </Link>
                            ) : (
                              <Avatar userId={rUser?.id ?? null} src={rUser?.avatar} name={rName} size="sm" />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-0.5">
                                {!reply.isAnonymous && rUser?.username ? (
                                  <Link href={`/profile/${encodeURIComponent(rUser.username)}`} className="text-sm font-semibold text-foreground hover:underline">{rName}</Link>
                                ) : (
                                  <span className="text-sm font-semibold text-foreground">{rName}</span>
                                )}
                                {rDate && <span className="text-xs text-muted-foreground">{formatDistanceToNow(rDate, { addSuffix: true })}</span>}
                              </div>
                              <p className="text-sm text-muted-foreground"><ExpandableText text={reply.content} /></p>
                              <div className="flex items-center gap-3 mt-1.5">
                                <button onClick={() => handleCommentYay(reply)} className={`flex items-center gap-1 text-xs transition-colors ${rs.hasYayed ? 'text-accent' : 'text-muted-foreground hover:text-accent'}`}>
                                  <ThumbsUp className="w-3 h-3" />{rs.yayCount > 0 && rs.yayCount}
                                </button>
                                <button onClick={() => handleCommentNay(reply)} className={`flex items-center gap-1 text-xs transition-colors ${rs.hasNayed ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                                  <ThumbsDown className="w-3 h-3" />{rs.nayCount > 0 && rs.nayCount}
                                </button>
                                <button onClick={() => setReplyingToId(replyingToId === comment.id ? null : comment.id)} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                                  Reply
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {replyingToId === comment.id && (
                    <div className="mt-2 flex gap-2">
                      <input autoFocus value={replyText} onChange={(e) => setReplyText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleReplySubmit(comment.id); } }} placeholder="Write a reply..." className="flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent" />
                      <button onClick={() => handleReplySubmit(comment.id)} disabled={isSubmittingReply || !replyText.trim()} className="flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground disabled:opacity-50">
                        <Send className="w-3 h-3" />{isSubmittingReply ? '...' : 'Send'}
                      </button>
                    </div>
                  )}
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
