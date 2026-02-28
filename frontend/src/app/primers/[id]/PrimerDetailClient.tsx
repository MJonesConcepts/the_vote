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
import { primers, type Primer, type Comment } from '@/lib/api';
import ShareDialog from '@/components/share/ShareDialog';
import RichTextRenderer from '@/components/richtext/RichTextRenderer';
import { useAuthStore } from '@/store/auth';

const safeNum = (n: any) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
const stripHash = (tag: string) => String(tag || '').replace(/^#/, '');
const safeDate = (d: any) => {
  const dt = d ? new Date(d) : null;
  return dt && !isNaN(dt.getTime()) ? dt : null;
};

export default function PrimerDetailClient() {
  const params = useParams();
  const router = useRouter();

  const primerId = useMemo(() => String((params as any)?.id || ''), [params]);
  const { user, isAuthenticated } = useAuthStore();

  const [primer, setPrimer] = useState<Primer | null>(null);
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

  const yaysToConvert = 10;

  useEffect(() => {
    if (!primerId) return;

    const load = async () => {
      try {
        setIsLoading(true);

        const primerRes = await primers.getById(primerId);
        setPrimer(primerRes.data ?? null);

        try {
          const commentsRes = await primers.getComments(primerId);
          setComments(Array.isArray(commentsRes.data) ? commentsRes.data : []);
        } catch (e) {
          console.warn('Comments failed to load (non-fatal):', e);
          setComments([]);
        }
      } catch (error) {
        console.error('Failed to load primer:', error);
        router.push('/404');
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [primerId, router]);

  const progress = useMemo(() => {
    const yayCount = safeNum(primer?.yayCount);
    return Math.min((yayCount / yaysToConvert) * 100, 100);
  }, [primer?.yayCount, yaysToConvert]);

  const handleYay = async () => {
    if (!primer) return;
    if (!isAuthenticated) return;
    if (primer.status !== 'ACTIVE') return;

    const primerIdSafe = primer.id;

    try {
      if (primer.hasYayed) {
        await primers.removeYay(primerIdSafe);
        setPrimer((p) => {
          if (!p) return p;
          const prevYays = safeNum(p.yayCount);
          return { ...p, hasYayed: false, yayCount: Math.max(prevYays - 1, 0) };
        });
        return;
      }

      const response = await primers.yay(primerIdSafe);
      const serverYayed = response?.data?.yayed;
      const rawServerYayCount = response?.data?.yayCount;
      const hasServerYayCount = typeof rawServerYayCount === 'number' && Number.isFinite(rawServerYayCount);
      const serverYayCount = hasServerYayCount ? rawServerYayCount : 0;
      const converted = Boolean(response?.data?.converted);
      const propId = response?.data?.propositionId;

      if (converted && typeof propId === 'string' && propId.length > 0) {
        setShowConvertedBanner(true);
        setConvertedPropositionId(propId);
      }

      setPrimer((p) => {
        if (!p) return p;
        const wasNayed = Boolean(p.hasNayed);
        const prevYays = safeNum(p.yayCount);
        const prevNays = safeNum(p.nayCount);
        return {
          ...p,
          hasYayed: typeof serverYayed === 'boolean' ? serverYayed : true,
          hasNayed: false,
          yayCount: hasServerYayCount ? serverYayCount : prevYays + 1,
          nayCount: wasNayed ? Math.max(prevNays - 1, 0) : prevNays,
        };
      });
    } catch (error) {
      console.error('Failed to yay:', error);
    }
  };

  const handleNay = async () => {
    if (!primer) return;
    if (!isAuthenticated) return;
    if (primer.status !== 'ACTIVE') return;

    const primerIdSafe = primer.id;

    try {
      if (primer.hasNayed) {
        await primers.removeNay(primerIdSafe);
        setPrimer((p) => {
          if (!p) return p;
          const prevNays = safeNum(p.nayCount);
          return { ...p, hasNayed: false, nayCount: Math.max(prevNays - 1, 0) };
        });
        return;
      }

      await primers.nay(primerIdSafe);
      setPrimer((p) => {
        if (!p) return p;
        const wasYayed = Boolean(p.hasYayed);
        const prevYays = safeNum(p.yayCount);
        const prevNays = safeNum(p.nayCount);
        return {
          ...p,
          hasNayed: true,
          hasYayed: false,
          nayCount: prevNays + 1,
          yayCount: wasYayed ? Math.max(prevYays - 1, 0) : prevYays,
        };
      });
    } catch (error) {
      console.error('Failed to nay:', error);
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!primerId) return;
    if (!newComment.trim()) return;
    if (!isAuthenticated) return;
    if (isSubmitting) return;

    setIsSubmitting(true);

    try {
      const response = await primers.createComment(primerId, newComment.trim());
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

  const onVisibilityChange = (visible: boolean) => {
    setIsInView(visible);
    if (!visible && mediaRef.current) {
      mediaRef.current.pause?.();
    }
  };

  const author = primer?.author;
  const authorAvatar = author?.avatar ?? undefined;
  const authorName = author?.displayName || author?.username || 'Anonymous';
  const authorUsername = author?.username ? `@${author.username}` : '';
  const createdAt = safeDate(primer?.createdAt);
  const tags = (primer?.tags || []).map(stripHash).filter(Boolean);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/primers"
          className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to primers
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

        <div className="space-y-4">
          <h1 className="text-2xl font-display font-bold text-foreground">{primer?.title}</h1>
          {primer?.content ? (
            <RichTextRenderer content={primer.content} className="richtext-body detail-richtext" liftColorsInDark />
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

        {primer?.mediaUrls?.length ? (
          <div ref={mediaContainerRef} className="space-y-4">
            <ImageGroup
              images={primer.mediaUrls.map((src) => ({
                src,
                alt: primer?.title || 'Primer media',
              }))}
            />
          </div>
        ) : null}

        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              {safeNum(primer?.yayCount)} / {yaysToConvert} approvals
            </div>
            <div>{progress.toFixed(0)}%</div>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Button
            onClick={handleYay}
            variant={primer?.hasYayed ? 'primary' : 'secondary'}
            disabled={!isAuthenticated || primer?.status !== 'ACTIVE'}
          >
            <ThumbsUp className="w-4 h-4" />
            Yay
          </Button>
          <Button
            onClick={handleNay}
            variant={primer?.hasNayed ? 'danger' : 'secondary'}
            disabled={!isAuthenticated || primer?.status !== 'ACTIVE'}
          >
            <ThumbsDown className="w-4 h-4" />
            Nay
          </Button>
          <Button variant="secondary" onClick={() => setShareOpen(true)}>
            <Share2 className="w-4 h-4" />
            Share
          </Button>
        </div>
      </Card>

      {showConvertedBanner && convertedPropositionId && (
        <Card className="border-primary/30 bg-primary/5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Lightbulb className="w-5 h-5 text-primary" />
              <div>
                <div className="font-semibold text-foreground">Primer converted!</div>
                <div className="text-sm text-muted-foreground">
                  This primer is now a proposition.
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
        itemTitle={primer?.title || 'Primer'}
        itemUrl={typeof window !== 'undefined' ? window.location.href : ''}
        enableExternal
        enableMemo
        enablePrimer
      />
    </div>
  );
}
