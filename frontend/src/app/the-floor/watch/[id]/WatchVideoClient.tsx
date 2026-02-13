'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Bell,
  UserPlus,
  ThumbsUp,
  ThumbsDown,
  Menu,
  Mic,
  Plus,
  Search,
  MoreVertical,
} from 'lucide-react';

import { Avatar, Button } from '@/components/ui';
import { videos, channels, comments as commentApi, type Comment, type Video } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { recordFloorView } from '@/lib/floorHistory';

export default function WatchVideoClient() {
  const params = useParams();
  const videoId = String((params as any)?.id || '');
  const { isAuthenticated, user } = useAuthStore();
  const [headerAvatar, setHeaderAvatar] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const wasPlayingRef = useRef(false);

  const [video, setVideo] = useState<Video | null>(null);
  const [related, setRelated] = useState<Video[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [isReacting, setIsReacting] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [isCommentsLoading, setIsCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [activeReplyId, setActiveReplyId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [isCommenting, setIsCommenting] = useState(false);
  const [commentError, setCommentError] = useState('');

  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(true);
  const [editThumbnailUrl, setEditThumbnailUrl] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isThumbUploading, setIsThumbUploading] = useState(false);

  useEffect(() => {
    if (!videoId) return;
    const load = async () => {
      try {
        setIsLoading(true);
        const res = await videos.getById(videoId);
        setVideo(res.data);

        await videos.view(videoId);
        setVideo((prev) =>
          prev ? { ...prev, viewCount: (prev.viewCount ?? 0) + 1 } : prev
        );

        const category = res.data?.category ?? undefined;
        const relatedRes = await videos.list({ category, page: 1, limit: 12 });
        setRelated((relatedRes.data ?? []).filter((v) => v.id !== videoId));
      } catch (error) {
        console.error('Failed to load video:', error);
        setVideo(null);
        setRelated([]);
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [videoId]);

  useEffect(() => {
    setHeaderAvatar(user?.avatar || null);
  }, [user?.avatar]);

  useEffect(() => {
    if (!videoId) return;
    const loadComments = async () => {
      try {
        setIsCommentsLoading(true);
        const res = await videos.getComments(videoId, 1, 50);
        setComments(res.data ?? []);
      } catch (error) {
        console.error('Failed to load comments:', error);
        setComments([]);
      } finally {
        setIsCommentsLoading(false);
      }
    };
    loadComments();
  }, [videoId]);

  // Pause video playback on incoming calls, resume after call ends.
  useEffect(() => {
    const onIncoming = () => {
      const el = videoRef.current;
      if (!el) return;
      wasPlayingRef.current = !el.paused && !el.ended;
      if (wasPlayingRef.current) {
        try {
          el.pause();
        } catch {
          // ignore
        }
      }
    };
    const onEnded = () => {
      const el = videoRef.current;
      if (!el) return;
      if (!wasPlayingRef.current) return;
      wasPlayingRef.current = false;
      const tryPlay = async () => {
        try {
          await el.play();
        } catch {
          // Autoplay may be blocked; user can tap play.
        }
      };
      void tryPlay();
    };
    window.addEventListener('thevote:call:incoming', onIncoming as EventListener);
    window.addEventListener('thevote:call:ended', onEnded as EventListener);
    return () => {
      window.removeEventListener('thevote:call:incoming', onIncoming as EventListener);
      window.removeEventListener('thevote:call:ended', onEnded as EventListener);
    };
  }, []);

  useEffect(() => {
    if (!video) return;
    setEditTitle(video.title || '');
    setEditDescription(video.description || '');
    setEditIsPublic(video.isPublic ?? true);
    setEditThumbnailUrl(video.thumbnailUrl || null);
  }, [video]);

  useEffect(() => {
    if (!video) return;
    const vid = (video as any)?.id ?? (video as any)?._id ?? '';
    if (!vid) return;
    recordFloorView(String(vid), user?.id);
  }, [video, user?.id]);

  const isOwner = useMemo(() => {
    if (!video || !user?.id) return false;
    return video.uploaderId === user.id;
  }, [video, user?.id]);

  const handleSubscribe = async () => {
    if (!video?.channel?.id) return;
    if (!isAuthenticated) return;
    try {
      setIsSubscribing(true);
      if (video.channel?.isSubscribed) {
        await channels.unsubscribe(video.channel.id);
        setVideo({
          ...video,
          channel: { ...video.channel, isSubscribed: false },
        });
      } else {
        await channels.subscribe(video.channel.id);
        setVideo({
          ...video,
          channel: { ...video.channel, isSubscribed: true },
        });
      }
    } catch (error) {
      console.error('Failed to update subscription:', error);
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleYay = async () => {
    if (!video || !isAuthenticated || isReacting) return;
    try {
      setIsReacting(true);
      if (video.hasYayed) {
        const res = await videos.removeYay(video.id);
        setVideo({ ...video, hasYayed: false, yayCount: res.data.yayCount, nayCount: res.data.nayCount });
        return;
      }
      const res = await videos.yay(video.id);
      setVideo({ ...video, hasYayed: true, hasNayed: false, yayCount: res.data.yayCount, nayCount: res.data.nayCount });
    } catch (error) {
      console.error('Failed to yay video:', error);
    } finally {
      setIsReacting(false);
    }
  };

  const handleNay = async () => {
    if (!video || !isAuthenticated || isReacting) return;
    try {
      setIsReacting(true);
      if (video.hasNayed) {
        const res = await videos.removeNay(video.id);
        setVideo({ ...video, hasNayed: false, yayCount: res.data.yayCount, nayCount: res.data.nayCount });
        return;
      }
      const res = await videos.nay(video.id);
      setVideo({ ...video, hasNayed: true, hasYayed: false, yayCount: res.data.yayCount, nayCount: res.data.nayCount });
    } catch (error) {
      console.error('Failed to nay video:', error);
    } finally {
      setIsReacting(false);
    }
  };

  const handleToggleFavorite = async () => {
    if (!video || !isAuthenticated) return;
    try {
      if (video.hasFavorited) {
        await videos.removeFavorite(video.id);
        setVideo({ ...video, hasFavorited: false });
      } else {
        await videos.favorite(video.id);
        setVideo({ ...video, hasFavorited: true });
      }
    } catch (error) {
      console.error('Failed to update favorite:', error);
    } finally {
      setIsMenuOpen(false);
    }
  };

  const handleCreateComment = async () => {
    if (!video || !isAuthenticated || isCommenting) return;
    const content = commentText.trim();
    if (!content) return;
    try {
      setIsCommenting(true);
      setCommentError('');
      const res = await videos.createComment(video.id, content);
      setComments((prev) => [res.data, ...prev]);
      setCommentText('');
      setVideo((prev) =>
        prev ? { ...prev, commentCount: (prev.commentCount ?? 0) + 1 } : prev
      );
    } catch (error: any) {
      setCommentError(error?.message || 'Failed to add comment');
    } finally {
      setIsCommenting(false);
    }
  };

  const handleCreateReply = async (parentId: string) => {
    if (!video || !isAuthenticated || isCommenting) return;
    const content = (replyDrafts[parentId] || '').trim();
    if (!content) return;
    try {
      setIsCommenting(true);
      setCommentError('');
      const res = await videos.createComment(video.id, content, parentId);
      setComments((prev) =>
        prev.map((comment) => {
          if (comment.id !== parentId) return comment;
          const nextReplies = [...(comment.replies ?? []), res.data];
          return { ...comment, replies: nextReplies, replyCount: (comment.replyCount ?? 0) + 1 };
        })
      );
      setReplyDrafts((prev) => ({ ...prev, [parentId]: '' }));
      setActiveReplyId(null);
      setVideo((prev) =>
        prev ? { ...prev, commentCount: (prev.commentCount ?? 0) + 1 } : prev
      );
    } catch (error: any) {
      setCommentError(error?.message || 'Failed to add reply');
    } finally {
      setIsCommenting(false);
    }
  };

  const handleDeleteComment = async (commentId: string, parentId?: string) => {
    if (!video || !isAuthenticated) return;
    try {
      await commentApi.remove(commentId);
      setComments((prev) => {
        if (!parentId) {
          return prev.filter((comment) => comment.id !== commentId);
        }
        return prev.map((comment) => {
          if (comment.id !== parentId) return comment;
          const nextReplies = (comment.replies ?? []).filter((reply) => reply.id !== commentId);
          return {
            ...comment,
            replies: nextReplies,
            replyCount: Math.max((comment.replyCount ?? 1) - 1, 0),
          };
        });
      });
      setVideo((prev) =>
        prev ? { ...prev, commentCount: Math.max((prev.commentCount ?? 1) - 1, 0) } : prev
      );
    } catch (error) {
      console.error('Failed to delete comment:', error);
    }
  };

  const handleSaveEdit = async () => {
    if (!video || !isOwner || isSavingEdit) return;
    try {
      setIsSavingEdit(true);
      const res = await videos.update(video.id, {
        title: editTitle,
        description: editDescription,
        isPublic: editIsPublic,
        thumbnailUrl: editThumbnailUrl || undefined,
      });
      setVideo(res.data);
    } catch (error) {
      console.error('Failed to update video:', error);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleThumbnailUpload = async (file?: File) => {
    if (!video || !isOwner || !file) return;
    try {
      setIsThumbUploading(true);
      const uploadRes = await videos.uploadThumbnail(file);
      const nextUrl = uploadRes.data.url;
      const updateRes = await videos.update(video.id, { thumbnailUrl: nextUrl });
      setEditThumbnailUrl(updateRes.data.thumbnailUrl || nextUrl || null);
      setVideo(updateRes.data);
    } catch (error) {
      console.error('Failed to update thumbnail:', error);
    } finally {
      setIsThumbUploading(false);
    }
  };

  const visibleComments = useMemo(() => {
    return comments.filter((comment) => !comment.parentId);
  }, [comments]);

  const renderComment = (comment: Comment) => {
    const replyDraft = replyDrafts[comment.id] || '';
    const showReplyBox = activeReplyId === comment.id;
    const canDelete = isAuthenticated && user?.id === comment.author?.id;

    return (
      <div key={comment.id} className="space-y-3 rounded-2xl border border-border/60 bg-card/80 p-4">
        <div className="flex items-start gap-3">
          <Avatar
            src={comment.author?.avatar || undefined}
            name={comment.author?.displayName || comment.author?.username || 'User'}
          />
          <div className="flex-1 space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">
                {comment.author?.displayName || comment.author?.username || 'User'}
              </span>
              <span className="text-xs text-muted-foreground">
                {comment.createdAt ? formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true }) : ''}
              </span>
            </div>
            <p className="text-sm text-foreground/90">{comment.content}</p>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <button
                className="hover:text-foreground"
                onClick={() => setActiveReplyId(showReplyBox ? null : comment.id)}
              >
                Reply
              </button>
              {canDelete ? (
                <button className="hover:text-foreground" onClick={() => handleDeleteComment(comment.id)}>
                  Delete
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {showReplyBox ? (
          <div className="space-y-2 rounded-xl border border-border/60 bg-background p-3">
            <textarea
              className="min-h-[70px] w-full resize-none rounded-lg border border-border/60 bg-transparent p-2 text-sm text-foreground"
              placeholder="Write a reply..."
              value={replyDraft}
              onChange={(event) =>
                setReplyDrafts((prev) => ({ ...prev, [comment.id]: event.target.value }))
              }
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setActiveReplyId(null)}>
                Cancel
              </Button>
              <Button size="sm" onClick={() => handleCreateReply(comment.id)} disabled={isCommenting || !replyDraft.trim()}>
                Reply
              </Button>
            </div>
          </div>
        ) : null}

        {(comment.replies ?? []).length ? (
          <div className="space-y-3 pl-6">
            {(comment.replies ?? []).map((reply) => (
              <div key={reply.id} className="rounded-xl border border-border/60 bg-background/70 p-3">
                <div className="flex items-start gap-3">
                  <Avatar
                    src={reply.author?.avatar || undefined}
                    name={reply.author?.displayName || reply.author?.username || 'User'}
                  />
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {reply.author?.displayName || reply.author?.username || 'User'}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {reply.createdAt ? formatDistanceToNow(new Date(reply.createdAt), { addSuffix: true }) : ''}
                      </span>
                    </div>
                    <p className="text-xs text-foreground/80">{reply.content}</p>
                    {user?.id === reply.author?.id ? (
                      <button className="text-[11px] text-muted-foreground hover:text-foreground" onClick={() => handleDeleteComment(reply.id, comment.id)}>
                        Delete
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/60 bg-background/80">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Link href="/the-floor" className="text-lg font-semibold text-foreground">
              The Floor
            </Link>
            <div className="hidden items-center gap-2 rounded-full border border-border/60 bg-card/60 px-3 py-1 text-xs text-muted-foreground md:flex">
              <Search size={14} />
              <span>Search</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="md:hidden">
              <Search size={18} />
            </Button>
            <Button variant="ghost" size="icon">
              <Bell size={18} />
            </Button>
            <Button variant="ghost" size="icon">
              <Plus size={18} />
            </Button>
            {headerAvatar ? (
              <Avatar src={headerAvatar} name={user?.displayName || user?.username || 'User'} />
            ) : (
              <Avatar name={user?.displayName || user?.username || 'User'} />
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 lg:flex-row">
        <section className="flex-1 space-y-6">
          <div className="overflow-hidden rounded-3xl border border-border/60 bg-card/80">
            {isLoading ? (
              <div className="aspect-video w-full animate-pulse bg-muted" />
            ) : video?.mediaUrl ? (
              <video
                ref={videoRef}
                className="aspect-video w-full bg-black"
                controls
                poster={video.thumbnailUrl || undefined}
                src={video.mediaUrl}
              />
            ) : (
              <div className="aspect-video w-full bg-muted" />
            )}
            <div className="space-y-4 p-4 md:p-6">
              <div className="space-y-2">
                <h1 className="text-2xl font-semibold text-foreground">{video?.title || 'Untitled video'}</h1>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <span>{(video?.viewCount ?? 0).toLocaleString()} views</span>
                  <span>•</span>
                  <span>
                    {video?.createdAt
                      ? formatDistanceToNow(new Date(video.createdAt), { addSuffix: true })
                      : 'Just now'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar
                    src={video?.channel?.avatar || undefined}
                    name={video?.channel?.name || 'Channel'}
                  />
                  <div>
                    <div className="text-sm font-semibold text-foreground">{video?.channel?.name || 'Channel'}</div>
                    <div className="text-xs text-muted-foreground">
                      {(video?.channel?.subscribersCount ?? 0).toLocaleString()} subscribers
                    </div>
                  </div>
                  <Button size="sm" onClick={handleSubscribe} disabled={isSubscribing}>
                    {video?.channel?.isSubscribed ? 'Subscribed' : 'Subscribe'}
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={handleYay} disabled={!isAuthenticated || isReacting}>
                    <ThumbsUp size={16} className="mr-2" />
                    {(video?.yayCount ?? 0).toLocaleString()}
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleNay} disabled={!isAuthenticated || isReacting}>
                    <ThumbsDown size={16} className="mr-2" />
                    {(video?.nayCount ?? 0).toLocaleString()}
                  </Button>
                  <div className="relative">
                    <Button variant="ghost" size="icon" onClick={() => setIsMenuOpen((prev) => !prev)}>
                      <MoreVertical size={18} />
                    </Button>
                    {isMenuOpen ? (
                      <div className="absolute right-0 top-12 z-10 w-48 rounded-xl border border-border/60 bg-popover p-2 shadow-lg">
                        <button
                          className="w-full rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-muted"
                          onClick={handleToggleFavorite}
                        >
                          {video?.hasFavorited ? 'Remove from favorites' : 'Save to favorites'}
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-border/60 bg-background/80 p-4 text-sm text-foreground/90">
                {video?.description || 'No description provided.'}
              </div>

              {isOwner ? (
                <div className="rounded-2xl border border-border/60 bg-background/80 p-4">
                  <div className="mb-3 text-sm font-semibold text-foreground">Edit video</div>
                  <div className="grid gap-3">
                    <input
                      className="w-full rounded-lg border border-border/60 bg-transparent px-3 py-2 text-sm"
                      value={editTitle}
                      onChange={(event) => setEditTitle(event.target.value)}
                      placeholder="Title"
                    />
                    <textarea
                      className="min-h-[120px] w-full rounded-lg border border-border/60 bg-transparent px-3 py-2 text-sm"
                      value={editDescription}
                      onChange={(event) => setEditDescription(event.target.value)}
                      placeholder="Description"
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-sm text-foreground">
                        <input
                          type="checkbox"
                          checked={editIsPublic}
                          onChange={(event) => setEditIsPublic(event.target.checked)}
                        />
                        Public
                      </label>
                      <label className="flex items-center gap-2 text-sm text-foreground">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(event) => handleThumbnailUpload(event.target.files?.[0])}
                          disabled={isThumbUploading}
                        />
                        {isThumbUploading ? 'Uploading...' : 'Update thumbnail'}
                      </label>
                    </div>
                    {editThumbnailUrl ? (
                      <img
                        src={editThumbnailUrl}
                        alt="Thumbnail"
                        className="h-36 w-64 rounded-2xl object-cover"
                      />
                    ) : null}
                    <div className="flex justify-end">
                      <Button size="sm" onClick={handleSaveEdit} disabled={isSavingEdit}>
                        {isSavingEdit ? 'Saving...' : 'Save changes'}
                      </Button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div className="rounded-3xl border border-border/60 bg-card/80 p-4 md:p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="text-lg font-semibold text-foreground">Comments</div>
              <div className="text-sm text-muted-foreground">
                {(video?.commentCount ?? 0).toLocaleString()} comments
              </div>
            </div>

            {commentError ? (
              <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive">
                {commentError}
              </div>
            ) : null}

            <div className="mb-4 space-y-3">
              <textarea
                className="min-h-[90px] w-full rounded-2xl border border-border/60 bg-transparent px-3 py-2 text-sm"
                placeholder="Add a comment"
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
              />
              <div className="flex justify-end">
                <Button size="sm" onClick={handleCreateComment} disabled={isCommenting || !commentText.trim()}>
                  Comment
                </Button>
              </div>
            </div>

            {isCommentsLoading ? (
              <div className="text-sm text-muted-foreground">Loading comments...</div>
            ) : (
              <div className="space-y-4">
                {visibleComments.length ? (
                  visibleComments.map(renderComment)
                ) : (
                  <div className="text-sm text-muted-foreground">No comments yet.</div>
                )}
              </div>
            )}
          </div>
        </section>

        <aside className="w-full max-w-md space-y-4">
          <div className="rounded-3xl border border-border/60 bg-card/80 p-4">
            <div className="mb-3 text-sm font-semibold text-foreground">Related videos</div>
            <div className="space-y-3">
              {related.length ? (
                related.map((item) => (
                  <Link
                    key={item.id}
                    href={`/the-floor/watch/${item.id}`}
                    className="flex items-start gap-3 rounded-2xl border border-border/50 bg-background/70 p-2 transition hover:bg-muted"
                  >
                    <img
                      src={item.thumbnailUrl || '/images/placeholder-video.png'}
                      alt={item.title}
                      className="h-20 w-32 rounded-xl object-cover"
                    />
                    <div className="flex-1">
                      <div className="line-clamp-2 text-sm font-semibold text-foreground">{item.title}</div>
                      <div className="text-xs text-muted-foreground">{item.channel?.name || 'Channel'}</div>
                      <div className="text-xs text-muted-foreground">
                        {(item.viewCount ?? 0).toLocaleString()} views
                      </div>
                    </div>
                  </Link>
                ))
              ) : (
                <div className="text-sm text-muted-foreground">No related videos found.</div>
              )}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
