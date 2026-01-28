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
import { primers, type Primer, type Comment, API_URL } from '@/lib/api';
import ShareDialog from '@/components/share/ShareDialog';
import RichTextRenderer from '@/components/richtext/RichTextRenderer';
import { useAuthStore } from '@/store/auth';

const safeNum = (n: any) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
const stripHash = (tag: string) => String(tag || '').replace(/^#/, '');
const safeDate = (d: any) => {
  const dt = d ? new Date(d) : null;
  return dt && !isNaN(dt.getTime()) ? dt : null;
};

export default function PrimerDetailPage() {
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

        // Load primer
        const primerRes = await primers.getById(primerId);
        setPrimer(primerRes.data ?? null);

        // Load comments (non-fatal)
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

    // Status is a lifecycle field; only ACTIVE should allow actions.
    if (primer.status !== 'ACTIVE') return;

    const primerIdSafe = primer.id;

    try {
      if (primer.hasYayed) {
        await primers.removeYay(primerIdSafe);

        setPrimer((p) => {
          if (!p) return p;
          const prevYays = safeNum(p.yayCount);
          return {
            ...p,
            hasYayed: false,
            yayCount: Math.max(prevYays - 1, 0),
          };
        });
        return;
      }

      const response = await primers.yay(primerIdSafe);

      // Backend returns: { yayCount, converted, propositionId? }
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
          hasYayed: true,
          hasNayed: false,
          yayCount: prevYays + 1,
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
          return {
            ...p,
            hasNayed: false,
            nayCount: Math.max(prevNays - 1, 0),
          };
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
      const content = newComment.trim();
      const response = await primers.createComment(primerId, content);

      setComments((prev) => [response.data, ...prev]);

      setPrimer((p) => {
        if (!p) return p;
        const prevCount = safeNum(p.commentCount);
        return { ...p, commentCount: prevCount + 1 };
      });

      setNewComment('');
    } catch (error) {
      console.error('Failed to comment:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleShare = async () => {
    if (typeof window === 'undefined' || !primer) return;
    setShareOpen(true);
  };

  // Defensive fields
  const yayCount = safeNum(primer?.yayCount);
  const nayCount = safeNum(primer?.nayCount);
  const commentCount = safeNum(primer?.commentCount);
  const viewCount = safeNum(primer?.viewCount);

  const createdAt = safeDate(primer?.createdAt);
  const displayTime = createdAt ? formatDistanceToNow(createdAt, { addSuffix: true }) : 'Unknown time';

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

  const displayContent = stripUrlsFromContent(primer?.content ?? '');

  const isAnonymous = Boolean(primer?.isAnonymous);
  const author = primer?.author;
  const authorUsername = author?.username ? String(author.username) : null;
  const authorName = isAnonymous ? 'Anonymous' : author?.displayName || 'Unknown';
  const authorAvatar = author?.avatar;

  const tags = Array.isArray(primer?.tags) ? primer?.tags : [];
  const mediaUrls = Array.isArray(primer?.mediaUrls) ? primer?.mediaUrls : [];
  const mediaTypes = Array.isArray(primer?.mediaTypes) ? primer?.mediaTypes : [];
  const contentUrl =
    typeof primer?.content === 'string'
      ? (primer?.content.match(/https?:\/\/[^\s]+/i)?.[0] ?? null)
      : null;
  const firstMedia = mediaUrls[0] ?? contentUrl ?? null;
  const firstMediaType = mediaTypes[0] ?? (contentUrl ? 'link' : undefined);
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

  const resolvedMediaEntries = mediaUrls.map((raw, idx) => {
    const src =
      raw.startsWith('http') || raw.startsWith('data:')
        ? raw
        : `${apiOrigin}${raw.startsWith('/') ? '' : '/'}${raw}`;
    const type = mediaTypes[idx] || inferType(src);
    return { src, type };
  });
  const imageItems = resolvedMediaEntries
    .filter((item) => String(item.type).startsWith('image'))
    .map((item) => ({ src: item.src }));
  const hasImageGroup = imageItems.length > 1;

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

  const showProgress = primer?.status === 'ACTIVE';

  const convertedToPropositionId =
    typeof primer?.convertedToPropositionId === 'string' && primer?.convertedToPropositionId.length > 0
      ? primer?.convertedToPropositionId
      : null;

  // ✅ Fix disabled type + consistent behavior
  const actionsDisabled = !isAuthenticated || primer?.status !== 'ACTIVE';

  if (isLoading) {
    return (
      <div className="h-full overflow-y-auto">
        <Card className="animate-pulse">
          <div className="h-8 w-3/4 bg-muted rounded mb-4" />
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-muted" />
            <div className="h-4 w-32 bg-muted rounded" />
          </div>
          <div className="space-y-2">
            <div className="h-4 w-full bg-muted rounded" />
            <div className="h-4 w-full bg-muted rounded" />
            <div className="h-4 w-2/3 bg-muted rounded" />
          </div>
        </Card>
      </div>
    );
  }

  if (!primer) {
    return (
      <div className="h-full overflow-y-auto">
        <Card className="text-center py-12">
          <p className="text-muted-foreground">Primer not found</p>
          <Link href="/primers">
            <Button variant="secondary" className="mt-4">
              Back to Primers
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="space-y-6">
        {/* Converted Banner */}
        {showConvertedBanner && convertedPropositionId && (
          <Card className="bg-gradient-to-r from-primary/20 to-accent/20 border-primary/30">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <Sparkles className="w-8 h-8 text-primary" />
                <div>
                  <h3 className="font-semibold text-primary">🎉 This primer just became a proposition!</h3>
                  <p className="text-muted-foreground text-sm">
                    Thanks to your yay, this idea has reached 10 yays and is now open for voting.
                  </p>
                </div>
              </div>
              <Link href={`/propositions/${encodeURIComponent(convertedPropositionId)}`}>
                <Button size="sm">
                  Vote Now
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {/* Back button */}
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-all"
        >
          <ArrowLeft className="w-5 h-5" />
          Back
        </button>

        {/* Primer */}
        <Card>
          {/* Badge & Status */}
          <div className="flex items-center justify-between mb-4">
            <span className="badge badge-vote flex items-center gap-1">
              <Lightbulb className="w-3 h-3" />
              Primer
            </span>

            {convertedToPropositionId && (
              <Link
                href={`/propositions/${encodeURIComponent(convertedToPropositionId)}`}
                className="badge bg-primary/10 text-primary border border-primary/30 flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3" />
                View Proposition
              </Link>
            )}
          </div>

          {/* Title */}
          <h1 className="text-2xl font-display font-bold text-foreground mb-4">{primer.title}</h1>

          {/* Author (defensive) */}
          {authorUsername ? (
            <Link href={`/profile/${encodeURIComponent(authorUsername)}`} className="flex items-center gap-3 mb-6">
              <Avatar src={authorAvatar} name={authorName} size="md" />
              <div>
                <span className="font-medium text-foreground hover:underline">{authorName}</span>
                <div className="text-sm text-muted-foreground">{displayTime}</div>
              </div>
            </Link>
          ) : (
            <div className="flex items-center gap-3 mb-6">
              <Avatar src={authorAvatar} name={authorName} size="md" />
              <div>
                <span className="font-medium text-foreground">{authorName}</span>
                <div className="text-sm text-muted-foreground">{displayTime}</div>
              </div>
            </div>
          )}

          {/* Content */}
            <RichTextRenderer
              content={displayContent}
              className="text-muted-foreground whitespace-pre-wrap mb-6 text-lg leading-relaxed richtext-body"
            />

            {mediaSrc && (
              <div ref={mediaContainerRef} className="mb-6 rounded-xl overflow-hidden">
                {hasImageGroup ? (
                  <ImageGroup images={imageItems} />
                ) : embed ? (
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
                  <img src={mediaSrc} alt="Primer media" className="w-full max-h-96 object-cover" />
                )}
              </div>
            )}

          {/* Category & Tags */}
          <div className="flex flex-wrap gap-2 mb-6">
            <span className="badge bg-muted text-muted-foreground">{primer.category}</span>

            {tags.map((rawTag) => {
              const cleaned = stripHash(rawTag);
              if (!cleaned) return null;

              return (
                <Link
                  key={cleaned}
                  href={`/feed/hashtag/${encodeURIComponent(cleaned)}`}
                  className="badge bg-muted text-muted-foreground hover:text-primary"
                >
                  #{cleaned}
                </Link>
              );
            })}
          </div>

          {/* Progress bar */}
          {showProgress && (
            <div className="p-4 bg-muted/30 rounded-xl mb-6">
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium text-muted-foreground">Progress to Proposition</span>
                <span className="text-primary font-semibold">
                  {yayCount}/{yaysToConvert} yays
                </span>
              </div>

              <div className="vote-bar h-3">
                <div className="vote-bar-fill bg-gradient-to-r from-yay to-vote-500" style={{ width: `${progress}%` }} />
              </div>

              {yayCount >= yaysToConvert - 3 && yayCount < yaysToConvert && (
                <p className="text-sm text-yay mt-2 flex items-center gap-1">
                  <Sparkles className="w-4 h-4" />
                  Almost there! {yaysToConvert - yayCount} more yay{yaysToConvert - yayCount !== 1 ? 's' : ''} to convert!
                </p>
              )}
            </div>
          )}

          {/* Stats */}
          <div className="flex items-center gap-6 py-4 border-y border-border mb-4 text-sm text-muted-foreground">
            <span>{yayCount} Yays</span>
            <span>{nayCount} Nays</span>
            <span>{commentCount} Comments</span>
            <span>{viewCount} Views</span>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleYay}
              disabled={actionsDisabled}
              className={clsx('yay-btn', primer.hasYayed && 'active')}
            >
              <ThumbsUp className={clsx('w-5 h-5', primer.hasYayed && 'fill-current')} />
              <span>Yay</span>
            </button>

            <button
              onClick={handleNay}
              disabled={actionsDisabled}
              className={clsx('nay-btn', primer.hasNayed && 'active')}
            >
              <ThumbsDown className={clsx('w-5 h-5', primer.hasNayed && 'fill-current')} />
              <span>Nay</span>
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
          itemTitle={primer?.title || 'Primer'}
          itemUrl={`${typeof window !== 'undefined' ? window.location.origin : ''}/primers/${encodeURIComponent(primer?.id ?? '')}`}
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
                  placeholder="Share your thoughts on this idea..."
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
            comments.map((comment) => {
              const cAuthor = comment.author;
              const cAuthorUsername = cAuthor?.username ? String(cAuthor.username) : null;
              const cName = comment.isAnonymous ? 'Anonymous' : cAuthor?.displayName || 'Unknown';
              const cAvatar = cAuthor?.avatar;
              const cCreated = safeDate(comment.createdAt);
              const cTime = cCreated ? formatDistanceToNow(cCreated, { addSuffix: true }) : 'Unknown time';

              const cYays = safeNum(comment.yayCount);
              const cNays = safeNum(comment.nayCount);

              return (
                <Card key={comment.id}>
                  <div className="flex items-start gap-3">
                    {cAuthorUsername ? (
                      <Link href={`/profile/${encodeURIComponent(cAuthorUsername)}`}>
                        <Avatar src={cAvatar} name={cName} size="md" />
                      </Link>
                    ) : (
                      <Avatar src={cAvatar} name={cName} size="md" />
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        {cAuthorUsername ? (
                          <Link
                            href={`/profile/${encodeURIComponent(cAuthorUsername)}`}
                            className="font-semibold text-foreground hover:underline"
                          >
                            {cName}
                          </Link>
                        ) : (
                          <span className="font-semibold text-foreground">{cName}</span>
                        )}

                        <span className="text-sm text-muted-foreground">{cTime}</span>
                      </div>

                      <p className="text-muted-foreground whitespace-pre-wrap">{comment.content}</p>

                      <div className="flex items-center gap-4 mt-2">
                        <button className="flex items-center gap-1 text-sm text-muted-foreground hover:text-yay">
                          <ThumbsUp className="w-4 h-4" />
                          {cYays}
                        </button>
                        <button className="flex items-center gap-1 text-sm text-muted-foreground hover:text-nay">
                          <ThumbsDown className="w-4 h-4" />
                          {cNays}
                        </button>
                        <button className="text-sm text-muted-foreground hover:text-muted-foreground">Reply</button>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
