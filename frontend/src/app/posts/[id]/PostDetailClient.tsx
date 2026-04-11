"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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
import ImageGroup from "@/components/media/ImageGroup";
import {
  posts,
  primers,
  propositions,
  videos,
  comments as commentsApi,
  type Post,
  type Comment,
  ApiError,
  API_URL,
  type Primer,
  type Proposition,
  type Video,
} from "@/lib/api";
import ShareDialog from "@/components/share/ShareDialog";
import RichTextRenderer from "@/components/richtext/RichTextRenderer";
import { useAuthStore } from "@/store/auth";

const safeNum = (n: any) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
const safeDate = (d: any) => {
  const dt = d ? new Date(d) : null;
  return dt && !isNaN(dt.getTime()) ? dt : null;
};

export default function PostDetailClient() {
  const params = useParams();
  const router = useRouter();

  const routePostId = useMemo(() => String((params as any)?.id ?? ""), [params]);
  const { user, isAuthenticated } = useAuthStore();

  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newComment, setNewComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const mediaContainerRef = useRef<HTMLDivElement | null>(null);
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [repostItem, setRepostItem] = useState<Post | Primer | Proposition | Video | null>(null);
  const [repostType, setRepostType] = useState<"post" | "primer" | "proposition" | "video" | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [commentInteractions, setCommentInteractions] = useState<Record<string, { hasYayed: boolean; hasNayed: boolean; yayCount: number; nayCount: number }>>({});
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());

  const showToastLocal = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 2500);
  };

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
    showToastLocal(msg);
    window.setTimeout(() => router.push("/auth/login"), 900);
  };

  const handleYay = async () => {
    if (!isAuthenticated) return requireAuth("Please login to yay");
    if (!post) return;
    if (!postKey) return;

    const wasYayed = !!post.hasYayed;
    const wasNayed = !!post.hasNayed;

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

      showToastLocal(err instanceof ApiError ? err.message : "Failed to yay");
    }
  };

  const handleNay = async () => {
    if (!isAuthenticated) return requireAuth("Please login to nay");
    if (!post) return;
    if (!postKey) return;

    const wasYayed = !!post.hasYayed;
    const wasNayed = !!post.hasNayed;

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

      showToastLocal(err instanceof ApiError ? err.message : "Failed to nay");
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
      showToastLocal(err instanceof ApiError ? err.message : "Failed to bookmark");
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
      showToastLocal("Comment posted!");
    } catch (err: any) {
      console.error("Failed to comment:", err);
      showToastLocal(err instanceof ApiError ? err.message : "Failed to comment");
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
    if (!isAuthenticated) return requireAuth("Please login to yay");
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
      showToastLocal("Failed to yay comment");
    }
  };

  const handleCommentNay = async (c: Comment) => {
    if (!isAuthenticated) return requireAuth("Please login to nay");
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
      showToastLocal("Failed to nay comment");
    }
  };

  const handleReplySubmit = async (parentId: string) => {
    const content = replyText.trim();
    if (!content || isSubmittingReply) return;
    if (!isAuthenticated) return requireAuth("Please login to reply");
    if (!postKey) return;

    setIsSubmittingReply(true);
    try {
      const res = await posts.createComment(postKey, content, parentId);
      const created = res.data;
      setComments((prev) =>
        prev.map((c) =>
          c.id === parentId
            ? { ...c, replies: [...(c.replies ?? []), created], replyCount: safeNum(c.replyCount) + 1 }
            : c
        )
      );
      setPost((p) => (p ? { ...p, commentCount: safeNum(p.commentCount) + 1 } : p));
      setExpandedReplies((prev) => new Set(prev).add(parentId));
      setReplyText("");
      setReplyingToId(null);
    } catch (err: any) {
      showToastLocal(err instanceof ApiError ? err.message : "Failed to reply");
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleShare = async () => {
    if (typeof window === "undefined" || !post) return;
    setShareOpen(true);
  };

  const createdAt = safeDate(post?.createdAt);
  const displayTime = createdAt ? formatDistanceToNow(createdAt, { addSuffix: true }) : "Unknown time";

  const postType = post?.postType ?? "STANDARD";
  const isSponsored = postType === "SPONSORED";
  const isPublicService = postType === "PUBLIC_SERVICE";
  const isAnon = !!post?.isAnonymous && !isPublicService;

  const author = post?.author;
  const authorUsername = !isAnon && author?.username ? String(author.username) : null;
  const authorName = isAnon
    ? "Anonymous"
    : isPublicService
      ? "Clerk's Office"
      : author?.displayName || "User";
  const authorAvatar = isSponsored
    ? null
    : isPublicService
      ? author?.avatar ?? "/users/clerkbot.png"
      : author?.avatar;

  const yayCount = safeNum(post?.yayCount);
  const nayCount = safeNum(post?.nayCount);
  const commentCount = safeNum(post?.commentCount);
  const shareCount = safeNum(post?.shareCount);
  const viewCount = safeNum(post?.viewCount);

  const mediaUrls = Array.isArray(post?.mediaUrls) ? post?.mediaUrls : [];
  const mediaTypes = Array.isArray(post?.mediaTypes) ? post?.mediaTypes : [];
  const firstMedia = mediaUrls[0] ?? null;
  const firstMediaType = mediaTypes[0];
  const apiOrigin = API_URL.replace(/\/api\/v1$/, "");
  const mediaSrc =
    firstMedia
      ? firstMedia.startsWith("http") || firstMedia.startsWith("data:")
        ? firstMedia
        : `${apiOrigin}${firstMedia.startsWith("/") ? "" : "/"}${firstMedia}`
      : null;

  const inferType = (url: string | null) => {
    if (!url) return "";
    const lower = url.toLowerCase();
    if (lower.startsWith("data:")) return lower.slice(5, lower.indexOf(";"));
    if (lower.endsWith(".mp4") || lower.endsWith(".webm") || lower.endsWith(".mov")) return "video";
    if (lower.endsWith(".mp3") || lower.endsWith(".wav") || lower.endsWith(".ogg")) return "audio";
    return "";
  };

  const resolvedMediaType = firstMediaType || inferType(mediaSrc);
  const isVideo = resolvedMediaType.startsWith("video") || resolvedMediaType === "video";
  const isAudio = resolvedMediaType.startsWith("audio") || resolvedMediaType === "audio";
  const isLink = firstMediaType === "link";

  const resolvedMediaEntries = mediaUrls.map((raw, idx) => {
    const src =
      raw.startsWith("http") || raw.startsWith("data:")
        ? raw
        : `${apiOrigin}${raw.startsWith("/") ? "" : "/"}${raw}`;
    const type = mediaTypes[idx] || inferType(src);
    return { src, type };
  });
  const imageItems = resolvedMediaEntries
    .filter((item) => String(item.type).startsWith("image"))
    .map((item) => ({ src: item.src }));
  const hasImageGroup = imageItems.length > 1;

  const getEmbed = (url: string | null) => {
    if (!url) return null;
    try {
      const u = new URL(url);
      const host = u.hostname.replace(/^www\./, "").toLowerCase();

      if (host === "youtu.be" || host.includes("youtube.com")) {
        let videoId = "";
        if (host === "youtu.be") {
          videoId = u.pathname.replace("/", "");
        } else if (u.pathname.startsWith("/embed/")) {
          videoId = u.pathname.split("/embed/")[1] || "";
        } else if (u.pathname.startsWith("/shorts/")) {
          videoId = u.pathname.split("/shorts/")[1] || "";
        } else {
          videoId = u.searchParams.get("v") || "";
        }
        if (!videoId) return null;
        return {
          provider: "youtube",
          src: `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&playsinline=1`,
        };
      }

      if (host.includes("facebook.com") || host === "fb.watch") {
        return {
          provider: "facebook",
          src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&width=560`,
        };
      }

      return null;
    } catch {
      return null;
    }
  };

  const embed = getEmbed(mediaSrc);

  const parseRepost = (content: string | undefined | null) => {
    if (!content) return null;
    const match = content.match(/::repost::(https?:\/\/[^\s]+)\s*/i);
    if (!match) return null;
    return match[1];
  };

  const repostUrl = parseRepost(post?.content);
  const displayText = repostUrl
    ? post?.content?.replace(/::repost::(https?:\/\/[^\s]+)\s*/i, "").trim()
    : post?.content;
  const stripUrls = (input?: string | null) => {
    if (!input) return "";
    const urlRegex = /https?:\/\/\S+/gi;
    return input.replace(urlRegex, "").replace(/\s{2,}/g, " ").trim();
  };
  const stripUrlsFromContent = (content?: string | null) => {
    if (!content) return "";
    try {
      const parsed = JSON.parse(content);
      if (parsed?.type === "richtext") {
        const html = typeof parsed.html === "string" ? parsed.html.replace(/https?:\/\/\S+/gi, "") : "";
        const text = typeof parsed.text === "string" ? stripUrls(parsed.text) : "";
        return JSON.stringify({ ...parsed, html, text });
      }
    } catch {
      // ignore
    }
    return stripUrls(content);
  };
  const displayContent = stripUrlsFromContent(displayText ?? "");

  useEffect(() => {
    if (!repostUrl) {
      setRepostItem(null);
      setRepostType(null);
      return;
    }

    try {
      const url = new URL(repostUrl);
      const parts = url.pathname.split("/").filter(Boolean);
      const type = parts[0] as "posts" | "primers" | "propositions" | "the-floor" | undefined;
      const id = parts[1];
      const maybeVideoId = parts[2];
      if (!type || !id) return;

      const load = async () => {
        try {
          if (type === "posts") {
            const res = await posts.getById(id);
            setRepostItem(res.data);
            setRepostType("post");
          } else if (type === "primers") {
            const res = await primers.getById(id);
            setRepostItem(res.data);
            setRepostType("primer");
          } else if (type === "propositions") {
            const res = await propositions.getById(id);
            setRepostItem(res.data as any);
            setRepostType("proposition");
          } else if (type === "the-floor" && id === "watch" && maybeVideoId) {
            const res = await videos.getById(maybeVideoId);
            setRepostItem(res.data as any);
            setRepostType("video");
          }
        } catch {
          setRepostItem(null);
          setRepostType(null);
        }
      };

      load();
    } catch {
      setRepostItem(null);
      setRepostType(null);
    }
  }, [repostUrl]);

  useEffect(() => {
    const container = mediaContainerRef.current;
    if (!container) return;

    const getScrollParent = (el: HTMLElement | null): HTMLElement | null => {
      let node = el?.parentElement ?? null;
      while (node) {
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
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
          {isSponsored ? (
            <div className="flex items-center gap-3">
              <div className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wide bg-primary/10 text-primary">
                Sponsored
              </div>
              <div className="text-sm text-muted-foreground">{displayTime}</div>
            </div>
          ) : authorUsername ? (
            <Link href={`/profile/${encodeURIComponent(authorUsername)}`} className="flex items-center gap-3">
              <Avatar userId={author?.id ?? null} src={authorAvatar} name={authorName} size="lg" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground hover:underline">{authorName}</span>
                  {isPublicService && (
                    <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-500">
                      Public Service
                    </span>
                  )}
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
              <Avatar userId={author?.id ?? null} src={authorAvatar} name={authorName} size="lg" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground">{authorName}</span>
                  {isPublicService && (
                    <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-500">
                      Public Service
                    </span>
                  )}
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

        <RichTextRenderer content={displayContent ?? ""} className="text-foreground text-lg whitespace-pre-wrap mb-4 richtext-body" />

        {repostUrl && repostItem && repostType && (
          <div className="mb-6 rounded-xl border border-border bg-muted/30 p-4">
            {repostType === "video" ? (
              <div className="flex items-center gap-2 mb-2">
                <Avatar
                  src={(repostItem as any).channel?.avatar ?? null}
                  name={(repostItem as any).channel?.name || "Channel"}
                  size="sm"
                />
                <div className="text-sm">
                  <div className="font-medium text-foreground">
                    {(repostItem as any).channel?.name || "Channel"}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 mb-2">
                <Avatar
                  src={(repostItem as any).author?.avatar ?? null}
                  name={(repostItem as any).author?.displayName || "User"}
                  size="sm"
                />
                <div className="text-sm">
                  <div className="font-medium text-foreground">
                    {(repostItem as any).author?.displayName || "User"}
                  </div>
                  {(repostItem as any).author?.username && (
                    <div className="text-muted-foreground text-xs">
                      @{(repostItem as any).author?.username}
                    </div>
                  )}
                </div>
              </div>
            )}

            {(repostItem as any).title && (
              <div className="text-sm font-semibold text-foreground mb-1">
                {(repostItem as any).title}
              </div>
            )}

            <div className="text-sm text-muted-foreground whitespace-pre-wrap mb-2">
              {repostType === "video"
                ? stripUrls((repostItem as any).description ?? "")
                : stripUrls((repostItem as any).content ?? "")}
            </div>

            {(() => {
              if (repostType === "video") {
                const vidId = (repostItem as any)?.id ?? (repostItem as any)?._id ?? "";
                const thumb = (repostItem as any).thumbnailUrl || "/thumbnails/prop_thumb_2.png";
                return (
                  <Link href={`/the-floor/watch/${vidId}`} className="block">
                    <div className="relative aspect-video rounded-lg overflow-hidden bg-black/70">
                      <img src={thumb} alt="Video thumbnail" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="rounded-full bg-black/60 px-3 py-2 text-xs text-white">Watch video</div>
                      </div>
                    </div>
                  </Link>
                );
              }
              const mediaUrls = Array.isArray((repostItem as any).mediaUrls) ? (repostItem as any).mediaUrls : [];
              const mediaTypes = Array.isArray((repostItem as any).mediaTypes) ? (repostItem as any).mediaTypes : [];
              const raw = mediaUrls[0];
              if (!raw) return null;

              const src =
                raw && (raw.startsWith("http") || raw.startsWith("data:"))
                  ? raw
                  : `${API_URL.replace(/\/api\/v1$/, "")}${raw.startsWith("/") ? "" : "/"}${raw}`;
              const type = mediaTypes[0] ?? "";
              const isLink = type === "link";

              const embed = (() => {
                try {
                  const u = new URL(src);
                  const host = u.hostname.replace(/^www\./, "").toLowerCase();
                  if (host === "youtu.be" || host.includes("youtube.com")) {
                    let videoId = "";
                    if (host === "youtu.be") videoId = u.pathname.replace("/", "");
                    else if (u.pathname.startsWith("/embed/")) videoId = u.pathname.split("/embed/")[1] || "";
                    else if (u.pathname.startsWith("/shorts/")) videoId = u.pathname.split("/shorts/")[1] || "";
                    else videoId = u.searchParams.get("v") || "";
                    if (!videoId) return null;
                    return `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&playsinline=1`;
                  }
                  if (host.includes("facebook.com") || host === "fb.watch") {
                    return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(src)}&show_text=false&width=560`;
                  }
                  return null;
                } catch {
                  return null;
                }
              })();

              if (embed) {
                return (
                  <div className="w-full max-h-[200px] bg-black flex items-center justify-center rounded-lg overflow-hidden">
                    <iframe
                      src={embed}
                      className="w-full h-[200px]"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      title="Reposted media"
                    />
                  </div>
                );
              }

              if (isLink) {
                return (
                  <a
                    href={src}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center rounded-full border border-border bg-muted/40 px-3 py-1 text-xs text-foreground hover:bg-muted transition-colors"
                  >
                    Open shared link
                  </a>
                );
              }

              return (
                <img
                  src={src}
                  alt="Reposted media"
                  className="w-full max-h-64 object-cover rounded-lg"
                />
              );
            })()}

            <div className="mt-2 text-xs text-muted-foreground">
              {repostType === "post"
                ? "Original Post"
                : repostType === "primer"
                  ? "Original Primer"
                  : repostType === "proposition"
                    ? "Original Proposition"
                    : "Original Video"}
            </div>
          </div>
        )}

        {mediaSrc && (
          <div ref={mediaContainerRef} className="mb-4 rounded-xl overflow-hidden">
            {hasImageGroup ? (
              <ImageGroup images={imageItems} />
            ) : embed ? (
              <div className="w-full max-h-[350px] bg-black flex items-center justify-center">
                <iframe
                  src={isInView ? embed.src : "about:blank"}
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
              <img
                src={mediaSrc}
                alt="Post media"
                className="w-full max-h-[500px] object-cover"
                loading="lazy"
              />
            )}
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

            <button
              onClick={handleShare}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted"
            >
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

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        itemTitle={post?.content?.slice(0, 60) || "Post"}
        itemUrl={`${typeof window !== "undefined" ? window.location.origin : ""}/posts/${encodeURIComponent(postKey ?? "")}`}
      />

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
                      <Avatar userId={cUser?.id ?? null} src={cUser?.avatar} name={cName} size="md" />
                    </Link>
                  ) : (
                    <Avatar userId={cUser?.id ?? null} src={cUser?.avatar} name={cName} size="md" />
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

                    {(() => {
                      const cs = getCommentState(c);
                      const replyCount = safeNum(c.replyCount) || (c.replies?.length ?? 0);
                      const isExpanded = expandedReplies.has(c.id);
                      return (
                        <>
                          <div className="flex items-center gap-4 mt-2">
                            <button
                              onClick={() => handleCommentYay(c)}
                              className={clsx("flex items-center gap-1 text-sm hover:text-accent transition-colors", cs.hasYayed ? "text-accent" : "text-muted-foreground")}
                            >
                              <ThumbsUp className="w-4 h-4" />
                              {cs.yayCount}
                            </button>
                            <button
                              onClick={() => handleCommentNay(c)}
                              className={clsx("flex items-center gap-1 text-sm hover:text-foreground transition-colors", cs.hasNayed ? "text-foreground" : "text-muted-foreground")}
                            >
                              <ThumbsDown className="w-4 h-4" />
                              {cs.nayCount}
                            </button>
                            <button
                              onClick={() => { setReplyingToId((prev) => (prev === c.id ? null : c.id)); setReplyText(""); }}
                              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                            >
                              Reply
                            </button>
                          </div>

                          {replyCount > 0 && (
                            <button
                              onClick={() => setExpandedReplies((prev) => {
                                const next = new Set(prev);
                                next.has(c.id) ? next.delete(c.id) : next.add(c.id);
                                return next;
                              })}
                              className="mt-1 text-xs text-primary hover:underline"
                            >
                              {isExpanded ? "Hide replies" : `${replyCount} ${replyCount === 1 ? "reply" : "replies"}`}
                            </button>
                          )}

                          {isExpanded && (c.replies ?? []).length > 0 && (
                            <div className="mt-2 ml-6 border-l-2 border-border pl-4 space-y-3">
                              {(c.replies ?? []).map((reply) => {
                                const rUser = reply.author;
                                const rName = reply.isAnonymous ? "Anonymous" : rUser?.displayName || "User";
                                const rUsername = !reply.isAnonymous && rUser?.username ? String(rUser.username) : null;
                                const rDate = reply.createdAt ? new Date(reply.createdAt) : null;
                                const rs = getCommentState(reply);
                                return (
                                  <div key={reply.id} className="flex items-start gap-2">
                                    {rUsername ? (
                                      <Link href={`/profile/${encodeURIComponent(rUsername)}`}>
                                        <Avatar userId={rUser?.id ?? null} src={rUser?.avatar} name={rName} size="sm" />
                                      </Link>
                                    ) : (
                                      <Avatar userId={rUser?.id ?? null} src={rUser?.avatar} name={rName} size="sm" />
                                    )}
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2 mb-0.5">
                                        {rUsername ? (
                                          <Link href={`/profile/${encodeURIComponent(rUsername)}`} className="text-sm font-semibold text-foreground hover:underline">{rName}</Link>
                                        ) : (
                                          <span className="text-sm font-semibold text-foreground">{rName}</span>
                                        )}
                                        {rDate && <span className="text-xs text-muted-foreground">{formatDistanceToNow(rDate, { addSuffix: true })}</span>}
                                      </div>
                                      <p className="text-sm text-muted-foreground whitespace-pre-wrap">{reply.content}</p>
                                      <div className="flex items-center gap-3 mt-1.5">
                                        <button onClick={() => handleCommentYay(reply)} className={clsx("flex items-center gap-1 text-xs transition-colors", rs.hasYayed ? "text-accent" : "text-muted-foreground hover:text-accent")}>
                                          <ThumbsUp className="w-3 h-3" />{rs.yayCount > 0 && rs.yayCount}
                                        </button>
                                        <button onClick={() => handleCommentNay(reply)} className={clsx("flex items-center gap-1 text-xs transition-colors", rs.hasNayed ? "text-foreground" : "text-muted-foreground hover:text-foreground")}>
                                          <ThumbsDown className="w-3 h-3" />{rs.nayCount > 0 && rs.nayCount}
                                        </button>
                                        <button onClick={() => setReplyingToId(replyingToId === c.id ? null : c.id)} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                                          Reply
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {replyingToId === c.id && (
                            <div className="mt-2 flex gap-2">
                              <input
                                autoFocus
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleReplySubmit(c.id); } }}
                                placeholder="Write a reply…"
                                className="flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent"
                              />
                              <button
                                onClick={() => handleReplySubmit(c.id)}
                                disabled={isSubmittingReply || !replyText.trim()}
                                className="flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground disabled:opacity-50"
                              >
                                <Send className="w-3 h-3" />
                                {isSubmittingReply ? "…" : "Send"}
                              </button>
                            </div>
                          )}
                        </>
                      );
                    })()}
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
