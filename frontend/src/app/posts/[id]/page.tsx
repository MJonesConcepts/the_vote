"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import clsx from "clsx";
import {
  ArrowLeft,
  ThumbsUp,
  ThumbsDown,
  MessageCircle,
  Share2,
  Bookmark,
  MoreHorizontal,
  Send,
} from "lucide-react";

import { Card, Button, Avatar } from "@/components/ui";
import { posts, type Post, type Comment, ApiError } from "@/lib/api";
import { useAuthStore } from "@/store/auth";

const safeNum = (n: any) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
const safeDate = (d: any) => {
  const dt = d ? new Date(d) : null;
  return dt && !isNaN(dt.getTime()) ? dt : null;
};

export default function PostDetailPage() {
  const params = useParams();
  const router = useRouter();

  const routePostId = useMemo(() => String((params as any)?.id ?? ""), [params]);
  const { user, isAuthenticated } = useAuthStore();

  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newComment, setNewComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 2500);
  };

  // Use ONE identifier everywhere (votes/comments/bookmarks)
  const postKey = useMemo(() => {
    const anyPost = post as any;
    return String(anyPost?._id ?? post?.id ?? routePostId ?? "");
  }, [post, routePostId]);

  useEffect(() => {
    if (!routePostId) return;

    const load = async () => {
      try {
        setIsLoading(true);

        const postRes = await posts.getById(routePostId);
        const loaded = postRes.data ?? null;

        setPost(loaded);

        // Load comments non-fatally
        try {
          const idForComments = String((loaded as any)?._id ?? loaded?.id ?? routePostId);
          const commentsRes = await posts.getComments(idForComments, 1, 50);
          setComments(Array.isArray(commentsRes.data) ? commentsRes.data : []);
        } catch (e) {
          console.warn("Comments failed to load (non-fatal):", e);
          setComments([]);
        }
      } catch (error) {
        console.error("Failed to load post:", error);
        router.push("/feed");
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [routePostId, router]);

  const requireAuth = (msg: string) => {
    showToast(msg);
    window.setTimeout(() => router.push("/auth/login"), 900);
  };

  const handleYay = async () => {
    if (!isAuthenticated) return requireAuth("Please login to yay");
    if (!post) return;
    if (!postKey) return;

    const wasYayed = !!post.hasYayed;
    const wasNayed = !!post.hasNayed;

    // Optimistic
    setPost((p) => {
      if (!p) return p;
      const yay = safeNum(p.yayCount);
      const nay = safeNum(p.nayCount);

      return {
        ...p,
        hasYayed: !wasYayed,
        hasNayed: false,
        yayCount: Math.max(0, yay + (wasYayed ? -1 : 1)),
        nayCount: Math.max(0, nay + (wasNayed ? -1 : 0)),
      };
    });

    try {
      if (wasYayed) await posts.removeYay(postKey);
      else await posts.yay(postKey);
    } catch (err: any) {
      // Revert
      setPost((p) => {
        if (!p) return p;
        const yay = safeNum(p.yayCount);
        const nay = safeNum(p.nayCount);

        return {
          ...p,
          hasYayed: wasYayed,
          hasNayed: wasNayed,
          yayCount: Math.max(0, yay + (wasYayed ? 1 : -1)),
          nayCount: Math.max(0, nay + (wasNayed ? 1 : 0)),
        };
      });

      showToast(err instanceof ApiError ? err.message : "Failed to yay");
    }
  };

  const handleNay = async () => {
    if (!isAuthenticated) return requireAuth("Please login to nay");
    if (!post) return;
    if (!postKey) return;

    const wasYayed = !!post.hasYayed;
    const wasNayed = !!post.hasNayed;

    // Optimistic
    setPost((p) => {
      if (!p) return p;
      const yay = safeNum(p.yayCount);
      const nay = safeNum(p.nayCount);

      return {
        ...p,
        hasNayed: !wasNayed,
        hasYayed: false,
        nayCount: Math.max(0, nay + (wasNayed ? -1 : 1)),
        yayCount: Math.max(0, yay + (wasYayed ? -1 : 0)),
      };
    });

    try {
      if (wasNayed) await posts.removeNay(postKey);
      else await posts.nay(postKey);
    } catch (err: any) {
      // Revert
      setPost((p) => {
        if (!p) return p;
        const yay = safeNum(p.yayCount);
        const nay = safeNum(p.nayCount);

        return {
          ...p,
          hasYayed: wasYayed,
          hasNayed: wasNayed,
          yayCount: Math.max(0, yay + (wasYayed ? 1 : 0)),
          nayCount: Math.max(0, nay + (wasNayed ? 1 : -1)),
        };
      });

      showToast(err instanceof ApiError ? err.message : "Failed to nay");
    }
  };

  const handleBookmark = async () => {
    if (!isAuthenticated) return requireAuth("Please login to bookmark");
    if (!post) return;
    if (!postKey) return;

    const was = !!post.hasBookmarked;

    setPost((p) => (p ? { ...p, hasBookmarked: !was } : p));

    try {
      if (was) await posts.removeBookmark(postKey);
      else await posts.bookmark(postKey);
    } catch (err: any) {
      setPost((p) => (p ? { ...p, hasBookmarked: was } : p));
      showToast(err instanceof ApiError ? err.message : "Failed to bookmark");
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = newComment.trim();
    if (!content || isSubmitting) return;

    if (!isAuthenticated) return requireAuth("Please login to comment");
    if (!postKey) return;

    setIsSubmitting(true);

    try {
      const res = await posts.createComment(postKey, content);
      const created = res.data;

      setComments((prev) => [created, ...prev]);
      setPost((p) => (p ? { ...p, commentCount: safeNum(p.commentCount) + 1 } : p));
      setNewComment("");
      showToast("Comment posted!");
    } catch (err: any) {
      console.error("Failed to comment:", err);
      showToast(err instanceof ApiError ? err.message : "Failed to comment");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="h-full overflow-y-auto py-4">
        <Card className="animate-pulse p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-full bg-muted" />
            <div className="space-y-2">
              <div className="h-4 w-32 bg-muted rounded" />
              <div className="h-3 w-24 bg-muted rounded" />
            </div>
          </div>
          <div className="space-y-2 mb-4">
            <div className="h-4 w-full bg-muted rounded" />
            <div className="h-4 w-3/4 bg-muted rounded" />
          </div>
        </Card>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="h-full overflow-y-auto py-4">
        <Card className="text-center py-12 p-6">
          <p className="text-muted-foreground">Post not found</p>
          <Link href="/feed">
            <Button variant="secondary" className="mt-4">
              Back to Feed
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  const createdAt = safeDate(post.createdAt);
  const displayTime = createdAt
    ? formatDistanceToNow(createdAt, { addSuffix: true })
    : "Unknown time";

  const isAnon = !!post.isAnonymous;
  const author = post.author;
  const authorUsername = !isAnon && author?.username ? String(author.username) : null;
  const authorName = isAnon ? "Anonymous" : author?.displayName || "User";
  const authorAvatar = author?.avatar;

  const yayCount = safeNum(post.yayCount);
  const nayCount = safeNum(post.nayCount);
  const commentCount = safeNum(post.commentCount);
  const shareCount = safeNum(post.shareCount);
  const viewCount = safeNum(post.viewCount);

  return (
    <div className="h-full overflow-y-auto py-4 space-y-4 relative">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-foreground text-background rounded-lg shadow-lg text-sm animate-fade-in">
          {toast}
        </div>
      )}

      <button
        onClick={() => router.back()}
        className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-all"
      >
        <ArrowLeft className="w-5 h-5" />
        Back
      </button>

      <Card className="p-6">
        <div className="flex items-start justify-between mb-4">
          {authorUsername ? (
            <Link href={`/profile/${encodeURIComponent(authorUsername)}`} className="flex items-center gap-3">
              <Avatar src={authorAvatar} name={authorName} size="lg" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground hover:underline">{authorName}</span>
                  {author?.isVerified && <span className="text-primary">✓</span>}
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span>@{authorUsername}</span>
                  <span>·</span>
                  <span>{displayTime}</span>
                </div>
              </div>
            </Link>
          ) : (
            <div className="flex items-center gap-3">
              <Avatar src={authorAvatar} name={authorName} size="lg" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground">{authorName}</span>
                  {author?.isVerified && <span className="text-primary">✓</span>}
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span>{displayTime}</span>
                </div>
              </div>
            </div>
          )}

          <button className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted">
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>

        <p className="text-foreground text-lg whitespace-pre-wrap mb-4">{post.content}</p>

        {Array.isArray(post.mediaUrls) && post.mediaUrls.length > 0 && (
          <div className="mb-4 rounded-xl overflow-hidden">
            <img
              src={post.mediaUrls[0]}
              alt="Post media"
              className="w-full max-h-[500px] object-cover"
              loading="lazy"
            />
          </div>
        )}

        <div className="flex items-center gap-6 py-4 border-y border-border mb-4 text-sm text-muted-foreground">
          <span>{yayCount} Yays</span>
          <span>{nayCount} Nays</span>
          <span>{commentCount} Comments</span>
          <span>{shareCount} Shares</span>
          <span>{viewCount} Views</span>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button onClick={handleYay} className={clsx("yay-btn", post.hasYayed && "active")}>
              <ThumbsUp className={clsx("w-5 h-5", post.hasYayed && "fill-current")} />
              <span>Yay</span>
            </button>

            <button onClick={handleNay} className={clsx("nay-btn", post.hasNayed && "active")}>
              <ThumbsDown className={clsx("w-5 h-5", post.hasNayed && "fill-current")} />
              <span>Nay</span>
            </button>

            <button className="flex items-center gap-2 px-4 py-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted">
              <Share2 className="w-5 h-5" />
              <span>Share</span>
            </button>
          </div>

          <button
            onClick={handleBookmark}
            className={clsx(
              "p-2 rounded-xl transition-all",
              post.hasBookmarked
                ? "text-primary bg-primary/10"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
            )}
          >
            <Bookmark className={clsx("w-5 h-5", post.hasBookmarked && "fill-current")} />
          </button>
        </div>
      </Card>

      <Card className="p-6">
        <form onSubmit={handleComment} className="flex items-start gap-3">
          <Avatar src={user?.avatar} name={user?.displayName || "User"} size="md" />
          <div className="flex-1">
            <textarea
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder={isAuthenticated ? "Write a comment..." : "Login to comment..."}
              rows={2}
              className="input-field resize-none mb-3"
              disabled={!isAuthenticated}
            />
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                isLoading={isSubmitting}
                disabled={!isAuthenticated || !newComment.trim()}
              >
                <Send className="w-4 h-4 mr-2" />
                Comment
              </Button>
            </div>
          </div>
        </form>
      </Card>

      <div id="comments" className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <MessageCircle className="w-5 h-5" />
          Comments ({comments.length})
        </h2>

        {comments.length === 0 ? (
          <Card className="text-center py-8 p-6">
            <p className="text-muted-foreground">No comments yet. Be the first to comment!</p>
          </Card>
        ) : (
          comments.map((c) => {
            const cCreated = safeDate(c.createdAt);
            const cTime = cCreated ? formatDistanceToNow(cCreated, { addSuffix: true }) : "Unknown time";

            const cIsAnon = !!c.isAnonymous;
            const cUser = c.author;
            const cUsername = !cIsAnon && cUser?.username ? String(cUser.username) : null;
            const cName = cIsAnon ? "Anonymous" : cUser?.displayName || "User";

            return (
              <Card key={c.id} className="p-4">
                <div className="flex items-start gap-3">
                  {cUsername ? (
                    <Link href={`/profile/${encodeURIComponent(cUsername)}`}>
                      <Avatar src={cUser?.avatar} name={cName} size="md" />
                    </Link>
                  ) : (
                    <Avatar src={cUser?.avatar} name={cName} size="md" />
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      {cUsername ? (
                        <Link
                          href={`/profile/${encodeURIComponent(cUsername)}`}
                          className="font-semibold text-foreground hover:underline"
                        >
                          {cName}
                        </Link>
                      ) : (
                        <span className="font-semibold text-foreground">{cName}</span>
                      )}

                      <span className="text-sm text-muted-foreground">{cTime}</span>
                    </div>

                    <p className="text-muted-foreground whitespace-pre-wrap">{c.content}</p>

                    <div className="flex items-center gap-4 mt-2">
                      <button className="flex items-center gap-1 text-sm text-muted-foreground hover:text-accent">
                        <ThumbsUp className="w-4 h-4" />
                        {safeNum(c.yayCount)}
                      </button>
                      <button className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                        <ThumbsDown className="w-4 h-4" />
                        {safeNum(c.nayCount)}
                      </button>
                      <button className="text-sm text-muted-foreground hover:text-foreground">Reply</button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
