'use client';

import { useEffect, useMemo, useState } from 'react';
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

export default function WatchVideoPage() {
  const params = useParams();
  const videoId = String((params as any)?.id || '');
  const { isAuthenticated, user } = useAuthStore();
  const [headerAvatar, setHeaderAvatar] = useState<string | null>(null);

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

  const handleCommentYay = async (comment: Comment) => {
    if (!isAuthenticated) return;
    try {
      if (comment.hasYayed) {
        const res = await commentApi.removeYay(comment.id);
        setComments((prev) =>
          prev.map((c) => (c.id === comment.id ? { ...c, hasYayed: false, yayCount: res.data.yayCount } : c))
        );
        return;
      }
      const res = await commentApi.yay(comment.id);
      setComments((prev) =>
        prev.map((c) =>
          c.id === comment.id ? { ...c, hasYayed: true, hasNayed: false, yayCount: res.data.yayCount } : c
        )
      );
    } catch (error) {
      console.error('Failed to yay comment:', error);
    }
  };

  const handleCommentNay = async (comment: Comment) => {
    if (!isAuthenticated) return;
    try {
      if (comment.hasNayed) {
        const res = await commentApi.removeNay(comment.id);
        setComments((prev) =>
          prev.map((c) => (c.id === comment.id ? { ...c, hasNayed: false, nayCount: res.data.nayCount } : c))
        );
        return;
      }
      const res = await commentApi.nay(comment.id);
      setComments((prev) =>
        prev.map((c) =>
          c.id === comment.id ? { ...c, hasNayed: true, hasYayed: false, nayCount: res.data.nayCount } : c
        )
      );
    } catch (error) {
      console.error('Failed to nay comment:', error);
    }
  };

  const handleUpdateVideo = async () => {
    if (!video || !isOwner || isSavingEdit) return;
    const title = editTitle.trim();
    if (!title) return;
    try {
      setIsSavingEdit(true);
      const res = await videos.update(video.id, {
        title,
        description: editDescription.trim() || undefined,
        thumbnailUrl: editThumbnailUrl || undefined,
        isPublic: editIsPublic,
      });
      setVideo(res.data);
    } catch (error) {
      console.error('Failed to update video:', error);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleThumbnailUpload = async (file: File) => {
    if (!file) return;
    try {
      setIsThumbUploading(true);
      const res = await videos.uploadThumbnail(file);
      setEditThumbnailUrl(res.data.url);
    } catch (error) {
      console.error('Failed to upload thumbnail:', error);
    } finally {
      setIsThumbUploading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="fixed inset-0 bg-[#0c1412] text-emerald-50 p-6 overflow-y-auto">
        <div
          className="p-6 rounded-xl"
          style={{ backgroundColor: '#0f1a17', border: '1px solid rgba(16,185,129,0.25)' }}
        >
          Loading...
        </div>
      </div>
    );
  }

  if (!video) {
    return (
      <div className="fixed inset-0 bg-[#0c1412] text-emerald-50 p-6 overflow-y-auto">
        <div
          className="p-6 rounded-xl"
          style={{ backgroundColor: '#0f1a17', border: '1px solid rgba(16,185,129,0.25)' }}
        >
          Video not found.
        </div>
      </div>
    );
  }

  const channel = video.channel;

  return (
    <div className="fixed inset-0 bg-[#0c1412] text-emerald-50 flex flex-col">
      <header className="h-14 border-b border-emerald-900/60 bg-[#111c19]/90 backdrop-blur flex items-center px-4 gap-4">
        <button className="p-2 rounded-lg hover:bg-emerald-900/40 lg:hidden" aria-label="Toggle navigation">
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <Menu className="w-5 h-5 hidden lg:block text-emerald-200/60" />
          <Link href="/feed" aria-label="Back to home feed">
            <img src="/icons/tv_logo.png" className="h-14 relative top-1" alt="The Vote" />
          </Link>
          <Link href="/the-floor" className="text-lg font-display font-bold text-emerald-50">
            The Floor
          </Link>
        </div>

        <div className="flex-1 flex items-center justify-center">
          <div className="max-w-xl w-full flex items-center gap-2">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-200/70" />
              <input
                placeholder="Search videos"
                className="w-full pl-9 pr-3 py-2 rounded-full bg-[#0f1a17] border border-emerald-900/70 text-sm text-emerald-50 placeholder:text-emerald-200/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>
            <button className="w-10 h-10 rounded-full bg-emerald-900/40 hover:bg-emerald-900/60 flex items-center justify-center">
              <Mic className="w-5 h-5 text-emerald-100/80" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link href="/the-floor/upload" className="hidden sm:flex">
            <Button size="sm" className="gap-2 bg-emerald-500 text-emerald-950 hover:bg-emerald-400">
              <Plus className="w-4 h-4" />
              Create
            </Button>
          </Link>
          <button className="p-2 rounded-full hover:bg-emerald-900/50">
            <Bell className="w-5 h-5" />
          </button>
          {headerAvatar ? (
            <Avatar src={headerAvatar} name={user?.displayName || 'User'} size="sm" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-emerald-900/50 border border-emerald-800/60" />
          )}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-6xl mx-auto grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-4">
          <div className="rounded-xl overflow-hidden bg-emerald-950/60">
            <video
              src={video.mediaUrl}
              controls
              className="w-full aspect-video bg-black"
            />
          </div>

          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-display font-bold">{video.title}</h1>
              <p className="text-emerald-200/70 text-sm">
                {video.viewCount ?? 0} views • {formatDistanceToNow(new Date(video.createdAt || Date.now()), { addSuffix: true })}
              </p>
            </div>
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsMenuOpen((v) => !v)}
                className="p-2 rounded-lg hover:bg-emerald-900/40"
                aria-label="Video options"
              >
                <MoreVertical className="w-5 h-5" />
              </button>
              {isMenuOpen ? (
                <div className="absolute right-0 mt-2 w-48 rounded-xl border border-emerald-900/70 bg-[#0f1a17] shadow-lg">
                  <button
                    type="button"
                    onClick={handleToggleFavorite}
                    className="w-full text-left px-4 py-2 text-sm text-emerald-100 hover:bg-emerald-900/40 rounded-xl"
                  >
                    {video.hasFavorited ? 'Remove from favorites' : 'Add to favorites'}
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          <div className="p-4 bg-[#0f1a17] border border-emerald-900/70 rounded-xl flex items-center gap-4">
            <Avatar src={channel?.avatar} name={channel?.name} size="md" />
            <div className="flex-1">
              <p className="font-semibold">{channel?.name}</p>
              <p className="text-xs text-emerald-200/70">
                {channel?.subscribersCount ?? 0} subscribers
              </p>
            </div>
            <Button
              onClick={handleSubscribe}
              disabled={isSubscribing}
              className={`gap-2 ${
                channel?.isSubscribed
                  ? 'bg-emerald-900/40 text-emerald-100 hover:bg-emerald-900/60'
                  : 'bg-emerald-500 text-emerald-950 hover:bg-emerald-400'
              }`}
            >
              {channel?.isSubscribed ? <Bell className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {channel?.isSubscribed ? 'Subscribed' : 'Subscribe'}
            </Button>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleYay}
              className={`px-3 py-2 rounded-lg border border-emerald-900/60 text-sm flex items-center gap-1 ${
                video.hasYayed ? 'bg-emerald-500/20 text-emerald-100' : 'text-emerald-200/70 hover:text-emerald-50'
              }`}
            >
              <ThumbsUp className="w-4 h-4" /> {video.yayCount ?? 0}
            </button>
            <button
              onClick={handleNay}
              className={`px-3 py-2 rounded-lg border border-emerald-900/60 text-sm flex items-center gap-1 ${
                video.hasNayed ? 'bg-emerald-500/20 text-emerald-100' : 'text-emerald-200/70 hover:text-emerald-50'
              }`}
            >
              <ThumbsDown className="w-4 h-4" /> {video.nayCount ?? 0}
            </button>
          </div>

          {video.description ? (
            <div className="p-4 bg-[#0f1a17] border border-emerald-900/70 rounded-xl">
              <p className="text-emerald-200/80 whitespace-pre-line">{video.description}</p>
            </div>
          ) : null}

          {isOwner ? (
            <div className="p-4 bg-[#0f1a17] border border-emerald-900/70 rounded-xl space-y-3">
              <p className="text-sm font-semibold">Edit video</p>
              <div className="space-y-2">
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-lg bg-[#0c1412] border border-emerald-900/70 px-3 py-2 text-emerald-50 text-sm"
                  placeholder="Title"
                />
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-lg bg-[#0c1412] border border-emerald-900/70 px-3 py-2 text-emerald-50 text-sm min-h-[100px]"
                  placeholder="Description"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditIsPublic((v) => !v)}
                    className={`px-3 py-2 rounded-lg border text-xs ${
                      editIsPublic
                        ? 'bg-emerald-500/20 text-emerald-100 border-emerald-500/40'
                        : 'border-emerald-900/60 text-emerald-200/70'
                    }`}
                  >
                    {editIsPublic ? 'Public' : 'Private'}
                  </button>
                  <label className="px-3 py-2 rounded-lg border border-emerald-900/60 text-xs cursor-pointer">
                    {isThumbUploading ? 'Uploading...' : 'Change thumbnail'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleThumbnailUpload(file);
                      }}
                    />
                  </label>
                  <Button size="sm" onClick={handleUpdateVideo} disabled={isSavingEdit}>
                    {isSavingEdit ? 'Saving...' : 'Save changes'}
                  </Button>
                </div>
                {editThumbnailUrl ? (
                  <div className="rounded-lg border border-emerald-900/60 overflow-hidden max-w-xs">
                    <img src={editThumbnailUrl} alt="Thumbnail preview" className="w-full h-full object-cover" />
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="space-y-3">
            <h2 className="text-sm uppercase text-emerald-200/70">
              Comments ({comments.length})
            </h2>
            <div className="p-4 bg-[#0f1a17] border border-emerald-900/70 rounded-xl space-y-3">
              <textarea
                className="w-full rounded-lg bg-[#0c1412] border border-emerald-900/70 px-3 py-2 text-emerald-50 min-h-[100px]"
                placeholder="Add a comment..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
              />
              <div className="flex justify-end">
                <Button
                  onClick={handleCreateComment}
                  disabled={!isAuthenticated || isCommenting}
                  className="bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
                >
                  Comment
                </Button>
              </div>
              {commentError ? <p className="text-sm text-red-300">{commentError}</p> : null}
              {isCommentsLoading ? (
                <p className="text-sm text-emerald-200/60">Loading comments...</p>
              ) : comments.length === 0 ? (
                <p className="text-sm text-emerald-200/60">No comments yet.</p>
              ) : (
                <div className="space-y-4">
                  {comments.map((comment) => (
                    <div key={comment.id} className="space-y-2">
                      <div className="flex items-start gap-3">
                        <Avatar
                          src={comment.author?.avatar}
                          name={comment.author?.displayName || comment.author?.username || 'User'}
                          size="sm"
                        />
                        <div className="flex-1">
                          <p className="text-sm font-semibold">{comment.author?.displayName || comment.author?.username}</p>
                          <p className="text-sm text-emerald-200/80 whitespace-pre-line">{comment.content}</p>
                          <div className="flex items-center gap-3 text-xs text-emerald-200/60 mt-2">
                            <button type="button" onClick={() => handleCommentYay(comment)}>
                              Yay ({comment.yayCount ?? 0})
                            </button>
                            <button type="button" onClick={() => handleCommentNay(comment)}>
                              Nay ({comment.nayCount ?? 0})
                            </button>
                            <button type="button" onClick={() => setActiveReplyId((prev) => (prev === comment.id ? null : comment.id))}>
                              Reply
                            </button>
                          </div>
                        </div>
                      </div>

                      {comment.replies?.length ? (
                        <div className="space-y-2 pl-10">
                          {comment.replies.map((reply) => (
                            <div key={reply.id} className="flex items-start gap-3">
                              <Avatar
                                src={reply.author?.avatar}
                                name={reply.author?.displayName || reply.author?.username || 'User'}
                                size="sm"
                              />
                              <div>
                                <p className="text-xs font-semibold">{reply.author?.displayName || reply.author?.username}</p>
                                <p className="text-sm text-emerald-200/80 whitespace-pre-line">{reply.content}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      {activeReplyId === comment.id ? (
                        <div className="pl-10 space-y-2">
                          <textarea
                            className="w-full rounded-lg bg-[#0c1412] border border-emerald-900/70 px-3 py-2 text-emerald-50 text-sm min-h-[70px]"
                            placeholder="Write a reply..."
                            value={replyDrafts[comment.id] || ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [comment.id]: e.target.value }))
                            }
                          />
                          <div className="flex justify-end">
                            <Button size="sm" onClick={() => handleCreateReply(comment.id)} disabled={isCommenting}>
                              Reply
                            </Button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <aside className="space-y-4">
          <h2 className="text-sm uppercase text-emerald-200/70">Up next</h2>
          <div className="space-y-4">
            {related.map((item) => (
              <Link key={item.id} href={`/the-floor/watch/${item.id}`} className="flex gap-3">
                <div className="w-40 aspect-video rounded-lg overflow-hidden bg-emerald-950/60 flex-shrink-0">
                  <img
                    src={item.thumbnailUrl || '/thumbnails/prop_thumb_2.png'}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold line-clamp-2">{item.title}</p>
                  <p className="text-xs text-emerald-200/70">
                    {item.channel?.name ?? 'Channel'}
                  </p>
                  <p className="text-xs text-emerald-200/60">
                    {item.viewCount ?? 0} views
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </aside>
        </div>
      </div>
    </div>
  );
}
