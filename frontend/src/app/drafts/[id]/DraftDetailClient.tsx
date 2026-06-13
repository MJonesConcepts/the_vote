'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { clsx } from 'clsx';
import {
  ArrowLeft,
  ThumbsUp,
  ThumbsDown,
  MessageCircle,
  Share2,
  Lightbulb,
  Sparkles,
  Send,
  ArrowRight,
} from 'lucide-react';

import { Card, Button, Avatar } from '@/components/ui';
import ImageGroup from '@/components/media/ImageGroup';
import { drafts, comments as commentsApi, type Draft, type Comment, ApiError } from '@/lib/api';
import ShareDialog from '@/components/share/ShareDialog';
import ExpandableText from '@/components/text/ExpandableText';
import { useAuthStore } from '@/store/auth';

const safeNum = (n: any) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
const stripHash = (tag: string) => String(tag || '').replace(/^#/, '');
const safeDate = (d: any) => {
  const dt = d ? new Date(d) : null;
  return dt && !isNaN(dt.getTime()) ? dt : null;
};

export default function DraftDetailClient() {
  const params = useParams();
  const router = useRouter();

  const draftId = useMemo(() => String((params as any)?.id || ''), [params]);
  const { user, isAuthenticated } = useAuthStore();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newComment, setNewComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const mediaContainerRef = useRef<HTMLDivElement | null>(null);
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const [showConvertedBanner, setShowConvertedBanner] = useState(false);
  const [convertedPropositionId, setConvertedPropositionId] = useState<string | null>(null);
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [commentInteractions, setCommentInteractions] = useState<Record<string, { hasYayed: boolean; hasNayed: boolean; yayCount: number; nayCount: number }>>({});
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());

  const yaysToConvert = 10;

  useEffect(() => {
    if (!draftId) return;

    const load = async () => {
      try {
        setIsLoading(true);

        // Load draft
        const draftRes = await drafts.getById(draftId);
        setDraft(draftRes.data ?? null);

        // Load comments (non-fatal)
        try {
          const commentsRes = await drafts.getComments(draftId);
          setComments(Array.isArray(commentsRes.data) ? commentsRes.data : []);
        } catch (e) {
          console.warn('Comments failed to load (non-fatal):', e);
          setComments([]);
        }
      } catch (error) {
        console.error('Failed to load draft:', error);
        router.push('/404');
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [draftId, router]);

  const progress = useMemo(() => {
    const yayCount = safeNum(draft?.yayCount);
    return Math.min((yayCount / yaysToConvert) * 100, 100);
  }, [draft?.yayCount, yaysToConvert]);

  const handleYay = async () => {
    if (!draft) return;
    if (!isAuthenticated) return;

    // Status is a lifecycle field; only ACTIVE should allow actions.
    if (draft.status !== 'ACTIVE') return;

    const draftIdSafe = draft.id;
    const previous = draft;
    const wasYayed = Boolean(draft.hasYayed);
    const wasNayed = Boolean(draft.hasNayed);
    const optimistic: Draft = {
      ...draft,
      hasYayed: !wasYayed,
      hasNayed: false,
      yayCount: Math.max(0, safeNum(draft.yayCount) + (wasYayed ? -1 : 1)),
      nayCount: Math.max(0, safeNum(draft.nayCount) + (wasNayed ? -1 : 0)),
    };

    setDraft(optimistic);

    try {
      if (draft.hasYayed) {
        await drafts.removeYay(draftIdSafe);
        return;
      }

      const response = await drafts.yay(draftIdSafe);

      // Backend returns: { yayCount, converted, propositionId? }
      const converted = Boolean(response?.data?.converted);
      const propId = response?.data?.propositionId;

      if (converted && typeof propId === 'string' && propId.length > 0) {
        setShowConvertedBanner(true);
        setConvertedPropositionId(propId);
      }

      if (typeof response?.data?.yayCount === 'number') {
        setDraft((p) => (p ? { ...p, yayCount: response.data.yayCount } : p));
      }
    } catch (error) {
      console.error('Failed to yay:', error);
      setDraft(previous);
    }
  };

  const handleNay = async () => {
    if (!draft) return;
    if (!isAuthenticated) return;
    if (draft.status !== 'ACTIVE') return;

    const draftIdSafe = draft.id;
    const previous = draft;
    const wasYayed = Boolean(draft.hasYayed);
    const wasNayed = Boolean(draft.hasNayed);
    const optimistic: Draft = {
      ...draft,
      hasNayed: !wasNayed,
      hasYayed: false,
      nayCount: Math.max(0, safeNum(draft.nayCount) + (wasNayed ? -1 : 1)),
      yayCount: Math.max(0, safeNum(draft.yayCount) + (wasYayed ? -1 : 0)),
    };

    setDraft(optimistic);

    try {
      if (draft.hasNayed) {
        await drafts.removeNay(draftIdSafe);
        return;
      }

      await drafts.nay(draftIdSafe);
    } catch (error) {
      console.error('Failed to nay:', error);
      setDraft(previous);
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftId) return;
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
      const response = await drafts.createComment(draftId, content);
      const created = response?.data;

      if (created) {
        setComments((prev) => prev.map((comment) => (comment.id === tempId ? created : comment)));
      }
    } catch (error) {
      console.error('Failed to comment:', error);
      setComments((prev) => prev.filter((comment) => comment.id !== tempId));
      setNewComment(content);
    } finally {
      setIsSubmitting(false);
    }
  };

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
      [c.id]: {
        hasYayed: !wasYayed,
        hasNayed: false,
        yayCount: Math.max(0, state.yayCount + (wasYayed ? -1 : 1)),
        nayCount: Math.max(0, state.nayCount + (wasNayed ? -1 : 0)),
      },
    }));

    try {
      if (wasYayed) await commentsApi.removeYay(c.id);
      else await commentsApi.yay(c.id);
    } catch {
      setCommentInteractions((prev) => ({
        ...prev,
        [c.id]: { hasYayed: wasYayed, hasNayed: wasNayed, yayCount: state.yayCount, nayCount: state.nayCount },
      }));
    }
  };

  const handleCommentNay = async (c: Comment) => {
    if (!isAuthenticated) return;
    const state = getCommentState(c);
    const wasYayed = state.hasYayed;
    const wasNayed = state.hasNayed;

    setCommentInteractions((prev) => ({
      ...prev,
      [c.id]: {
        hasNayed: !wasNayed,
        hasYayed: false,
        nayCount: Math.max(0, state.nayCount + (wasNayed ? -1 : 1)),
        yayCount: Math.max(0, state.yayCount + (wasYayed ? -1 : 0)),
      },
    }));

    try {
      if (wasNayed) await commentsApi.removeNay(c.id);
      else await commentsApi.nay(c.id);
    } catch {
      setCommentInteractions((prev) => ({
        ...prev,
        [c.id]: { hasYayed: wasYayed, hasNayed: wasNayed, yayCount: state.yayCount, nayCount: state.nayCount },
      }));
    }
  };

  const handleReplySubmit = async (parentId: string) => {
    const content = replyText.trim();
    if (!content || isSubmittingReply || !isAuthenticated || !draftId) return;

    setIsSubmittingReply(true);
    try {
      const res = await drafts.createComment(draftId, content, parentId);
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
    } catch (error) {
      console.error('Failed to reply:', error);
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleConvert = async () => {
    if (!draft) return;
    if (!isAuthenticated) return;

    try {
      const response = await drafts.convertToProposition(draft.id);
      const propId = response?.data?.propositionId;

      if (propId) {
        router.push(`/propositions/${propId}`);
      }
    } catch (error) {
      console.error('Failed to convert to proposition:', error);
    }
  };

  const onVisibilityChange = (visible: boolean) => {
    setIsInView(visible);
    if (!visible && mediaRef.current) {
      mediaRef.current.pause?.();
    }
  };

  const coverImage = draft?.coverImage || draft?.mediaUrls?.[0] || '';
  const author = draft?.author;
  const authorAvatar = author?.avatar ?? undefined;
  const authorName = author?.displayName || author?.username || 'Anonymous';
  const authorUsername = author?.username ? `@${author.username}` : '';
  const createdAt = safeDate(draft?.createdAt);

  const tags = (draft?.tags || []).map(stripHash).filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <Link
          href="/drafts"
          className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to drafts
        </Link>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setShareOpen(true)}>
            <Share2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Draft */}
      <Card className="p-6 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <Link href={authorUsername ? `/profile/${encodeURIComponent(authorUsername)}` : '#'} className="flex items-center gap-3 hover:opacity-80 transition-opacity">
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

        <div className="space-y-4">
          <h1 className="text-2xl font-display font-bold text-foreground">{draft?.title}</h1>
          {draft?.content ? (
            <p className="text-foreground">
              <ExpandableText text={draft.content} />
            </p>
          ) : (
            <p className="text-muted-foreground">No content</p>
          )}
        </div>

        {!!tags.length && (
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <Link
                key={tag}
                href={`/feed/hashtag/${encodeURIComponent(tag)}`}
                className="px-3 py-1 rounded-full bg-muted text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                #{tag}
              </Link>
            ))}
          </div>
        )}

        {/* Media */}
        {draft?.mediaUrls?.length ? (
          <div ref={mediaContainerRef} className="space-y-4">
            <ImageGroup
              images={draft.mediaUrls.map((src) => ({
                src,
                alt: draft?.title || 'Draft media',
              }))}
            />
          </div>
        ) : null}

        {/* Progress */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              {safeNum(draft?.yayCount)} / {yaysToConvert} approvals
            </div>
            <div>{progress.toFixed(0)}%</div>
          </div>
          <div className="h-2 rounded-full bg-[#DBFFE7] overflow-hidden">
            <div
              className="h-full transition-all"
              style={{
                width: `${progress}%`,
                background: 'linear-gradient(90deg, #DBFFE7 0%, #309113 100%)',
              }}
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 flex-wrap">
          <Button
            onClick={handleYay}
            variant={draft?.hasYayed ? 'primary' : 'secondary'}
            disabled={!isAuthenticated || draft?.status !== 'ACTIVE'}
          >
            <ThumbsUp className="w-4 h-4" />
            Yay
          </Button>
          <Button
            onClick={handleNay}
            variant={draft?.hasNayed ? 'danger' : 'secondary'}
            disabled={!isAuthenticated || draft?.status !== 'ACTIVE'}
          >
            <ThumbsDown className="w-4 h-4" />
            Nay
          </Button>
          <Button variant="secondary" onClick={() => setShareOpen(true)}>
            <Share2 className="w-4 h-4" />
            Share
          </Button>

          {progress >= 100 && (
            <Button onClick={handleConvert} className="ml-auto">
              Convert to proposition
              <ArrowRight className="w-4 h-4" />
            </Button>
          )}
        </div>
      </Card>

      {/* Conversion banner */}
      {showConvertedBanner && convertedPropositionId && (
        <Card className="border-primary/30 bg-primary/5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Lightbulb className="w-5 h-5 text-primary" />
              <div>
                <div className="font-semibold text-foreground">Draft converted!</div>
                <div className="text-sm text-muted-foreground">
                  This draft is now a proposition.
                </div>
              </div>
            </div>
            <Link href={`/propositions/${convertedPropositionId}`}>
              <Button variant="primary" size="sm">
                View proposition
              </Button>
            </Link>
          </div>
        </Card>
      )}

      {/* Comments */}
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
            const commentDate = safeDate(comment.createdAt);

            const cs = getCommentState(comment);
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
                      <input autoFocus value={replyText} onChange={(e) => setReplyText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleReplySubmit(comment.id); } }} placeholder="Write a reply…" className="flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent" />
                      <button onClick={() => handleReplySubmit(comment.id)} disabled={isSubmittingReply || !replyText.trim()} className="flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground disabled:opacity-50">
                        <Send className="w-3 h-3" />{isSubmittingReply ? '…' : 'Send'}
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
        itemTitle={draft?.title || 'Draft'}
        itemUrl={typeof window !== 'undefined' ? window.location.href : ''}
        enableExternal
        enableMemo
        enablePrimer
      />
    </div>
  );
}
