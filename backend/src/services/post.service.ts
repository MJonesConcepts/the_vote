import prisma from "../config/database.js";
import config from "../config/index.js";
import { CreatePostRequest, FeedItem } from "../types/index.js";
import { blockchain } from "./blockchain.service.js";
import {
  sanitizeUser,
  AppError,
  parsePagination,
  createPaginationMeta,
  extractHashtags,
  extractMentions,
  isSuperuser,
  sanitizeUserWithContext,
  makeAnonymousUser,
} from "../utils/helpers.js";

export class PostService {
  private ensureEditable(yayCount: number) {
    if (yayCount >= config.voting.primerYayThreshold) {
      throw new AppError(
        `Post is locked after ${config.voting.primerYayThreshold} yays`,
        400
      );
    }
  }

  // Create post
  async create(userId: string, data: CreatePostRequest): Promise<FeedItem> {
    const author = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    const isAdmin = isSuperuser(author);
    const hashtags = extractHashtags(data.content);
    const mentions = extractMentions(data.content);
    const postType = isAdmin ? (data.postType || "STANDARD") : "STANDARD";

    // Look up community name if this is a community post
    let communityInfo: { id: string; name: string } | undefined;
    if (data.communityId) {
      const c = await prisma.community.findUnique({ where: { id: data.communityId }, select: { id: true, name: true } });
      if (c) communityInfo = c;
    }

    const post = await prisma.post.create({
      data: {
        authorId: userId,
        postType: postType as any,
        content: data.content,
        mediaUrls: data.mediaUrls || [],
        mediaTypes: data.mediaTypes || [],
        visibility: data.visibility || "PUBLIC",
        isAnonymous: data.isAnonymous || false,
        ...(data.communityId ? { communityId: data.communityId } : {}),
      },
      include: {
        author: true,
        _count: {
          select: {
            yays: true,
            nays: true,
            comments: true,
            shares: true,
          },
        },
      },
    });

    // -----------------------------
    // HASHTAGS
    // -----------------------------
    if (hashtags.length > 0) {
      for (const tag of hashtags) {
        const hashtag = await prisma.hashtag.upsert({
          where: { tag },
          update: { usageCount: { increment: 1 } },
          create: { tag, usageCount: 1 },
        });

        // push hashtag.id into post.hashtagIds
        const exists = await prisma.postHashtag.findFirst({
          where: { postId: post.id, hashtagId: hashtag.id },
        });

        if (!exists) {
          await prisma.postHashtag.create({
            data: {
              postId: post.id,
              hashtagId: hashtag.id,
            },
          });
        }
      }
    }

    // -----------------------------
    // MENTIONS
    // -----------------------------
    if (mentions.length > 0) {
      const mentionedUsers = await prisma.user.findMany({
        where: { username: { in: mentions } },
        select: { id: true },
      });

      for (const mentionedUser of mentionedUsers) {
        await prisma.mention.create({
          data: {
            userId,
            mentionedUserId: mentionedUser.id,
            postId: post.id,
          },
        });

        await prisma.notification.create({
          data: {
            receiverId: mentionedUser.id,
            senderId: userId,
            type: "MENTION",
            title: "New Mention",
            body: "You were mentioned in a post",
            data: { postId: post.id },
          },
        });
      }
    }

    blockchain.postCreated(post.id, userId, post.content.slice(0, 80), hashtags, communityInfo);
    return this.formatPost(post, userId);
  }

  // Get post by ID
  async getById(postId: string, currentUserId?: string): Promise<FeedItem> {
    // ✅ Correct query: find by post id
    const post = await prisma.post.findUnique({
      where: { id: postId },
      include: {
        author: true,
        _count: {
          select: {
            yays: true,
            nays: true,
            comments: true,
            shares: true,
          },
        },
      },
    });

    if (!post) throw new AppError("Post not found", 404);

    if (post.isArchived && post.authorId !== currentUserId) {
      throw new AppError("Post not found", 404);
    }

    // Visibility checks (basic)
    if (post.visibility !== "PUBLIC" && post.authorId !== currentUserId) {
      if (post.visibility === "PRIVATE") throw new AppError("Post not found", 404);
      // If you later add associates/followers checks, do it here.
    }

    await prisma.post.update({
      where: { id: postId },
      data: { viewCount: { increment: 1 } },
    });

    return this.formatPost(post, currentUserId);
  }

  // Get user posts
  async getUserPosts(userId: string, currentUserId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const whereClause: any = { authorId: userId };
    if (currentUserId !== userId) whereClause.visibility = "PUBLIC";
    if (currentUserId !== userId) whereClause.isArchived = false;

    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where: whereClause,
        include: {
          author: true,
          _count: {
            select: {
              yays: true,
              nays: true,
              comments: true,
              shares: true,
            },
          },
        },
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.post.count({ where: whereClause }),
    ]);

    return {
      data: await Promise.all(posts.map((p) => this.formatPost(p, currentUserId))),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // Update post
  async update(postId: string, userId: string, data: Partial<CreatePostRequest>): Promise<FeedItem> {
    // ✅ Correct: find post by id
    const post = await prisma.post.findUnique({
      where: { id: postId },
      include: {
        author: true,
        _count: {
          select: { yays: true, nays: true, comments: true, shares: true },
        },
      },
    });

    if (!post) throw new AppError("Post not found", 404);
    if (post.authorId !== userId) throw new AppError("Not authorized", 403);
    this.ensureEditable(Number(post._count?.yays ?? 0));

    const updated = await prisma.post.update({
      where: { id: postId },
      data: {
        content: data.content ?? post.content,
        mediaUrls: data.mediaUrls ?? post.mediaUrls,
        mediaTypes: data.mediaTypes ?? post.mediaTypes,
        visibility: (data.visibility as any) ?? post.visibility,
        isAnonymous: typeof data.isAnonymous === "boolean" ? data.isAnonymous : post.isAnonymous,
      },
      include: {
        author: true,
        _count: {
          select: { yays: true, nays: true, comments: true, shares: true },
        },
      },
    });

    return this.formatPost(updated, userId);
  }

  // Delete post
  async delete(postId: string, userId: string): Promise<void> {
    const post = await prisma.post.findUnique({
      where: { id: postId },
      include: { _count: { select: { yays: true } } },
    });
    if (!post) throw new AppError("Post not found", 404);
    if (post.authorId !== userId) throw new AppError("Not authorized", 403);
    this.ensureEditable(Number(post._count?.yays ?? 0));

    await prisma.post.delete({ where: { id: postId } });
  }

  // ---------------------------------------------------
  // NEW: Archive / Unarchive (author-only)
  // Requires Post model to have: isArchived Boolean, archivedAt DateTime?
  // ---------------------------------------------------
  async archive(postId: string, userId: string): Promise<FeedItem> {
    const post = await prisma.post.findUnique({
      where: { id: postId },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    if (!post) throw new AppError("Post not found", 404);
    if (post.authorId !== userId) throw new AppError("Not authorized", 403);
    this.ensureEditable(Number(post._count?.yays ?? 0));

    const updated = await prisma.post.update({
      where: { id: postId },
      data: {
        isArchived: true as any,
        archivedAt: new Date() as any,
      },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    return this.formatPost(updated, userId);
  }

  async unarchive(postId: string, userId: string): Promise<FeedItem> {
    const post = await prisma.post.findUnique({
      where: { id: postId },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    if (!post) throw new AppError("Post not found", 404);
    if (post.authorId !== userId) throw new AppError("Not authorized", 403);

    const updated = await prisma.post.update({
      where: { id: postId },
      data: {
        isArchived: false as any,
        archivedAt: null as any,
      },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    return this.formatPost(updated, userId);
  }

  // Admin: archive/unarchive any post
  async adminArchive(postId: string): Promise<FeedItem> {
    const post = await prisma.post.findUnique({
      where: { id: postId },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    if (!post) throw new AppError("Post not found", 404);

    const updated = await prisma.post.update({
      where: { id: postId },
      data: { isArchived: true as any, archivedAt: new Date() as any },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    return this.formatPost(updated, undefined);
  }

  async adminUnarchive(postId: string): Promise<FeedItem> {
    const post = await prisma.post.findUnique({
      where: { id: postId },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    if (!post) throw new AppError("Post not found", 404);

    const updated = await prisma.post.update({
      where: { id: postId },
      data: { isArchived: false as any, archivedAt: null as any },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    return this.formatPost(updated, undefined);
  }

  // ---------------------------------------------------
  // NEW: Hide / Unhide (per-user)
  // Requires a join model, e.g. HiddenPost(userId, postId)
  // Prisma client name assumed: prisma.hiddenPost
  // ---------------------------------------------------
  async hide(postId: string, userId: string): Promise<void> {
    const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true } });
    if (!post) throw new AppError("Post not found", 404);

    // ✅ Mongo-safe duplicate prevention
    const existing = await (prisma as any).hiddenPost?.findFirst?.({
      where: { userId, postId },
    });

    if (!existing) {
      await (prisma as any).hiddenPost?.create?.({
        data: { userId, postId },
      });
    }
  }

  async unhide(postId: string, userId: string): Promise<void> {
    await (prisma as any).hiddenPost?.deleteMany?.({
      where: { userId, postId },
    });
  }

  // ---------------------------------------------------
  // NEW: Pin / Unpin (per-user)
  // Requires a join model, e.g. PinnedPost(userId, postId, createdAt)
  // Prisma client name assumed: prisma.pinnedPost
  // ---------------------------------------------------
  async pin(postId: string, userId: string): Promise<void> {
    const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true } });
    if (!post) throw new AppError("Post not found", 404);

    const existing = await (prisma as any).pinnedPost?.findFirst?.({
      where: { userId, postId },
    });

    if (!existing) {
      await (prisma as any).pinnedPost?.create?.({
        data: { userId, postId },
      });
    }
  }

  async unpin(postId: string, userId: string): Promise<void> {
    await (prisma as any).pinnedPost?.deleteMany?.({
      where: { userId, postId },
    });
  }

  // Yay (like) a post
  async yay(postId: string, userId: string): Promise<{ yayCount: number }> {
    // ✅ Mongo-safe: findFirst instead of findUnique(userId_postId)
    const existingNay = await prisma.nay.findFirst({
      where: { userId, postId },
    });

    if (existingNay) {
      await prisma.nay.delete({ where: { id: existingNay.id } });
    }

    const existingYay = await prisma.yay.findFirst({
      where: { userId, postId },
    });

    if (existingYay) throw new AppError("Already yayed", 400);

    await prisma.yay.create({ data: { userId, postId } });

    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: { authorId: true, communityId: true, community: { select: { id: true, name: true } } },
    });
    blockchain.yay(userId, postId, 'post', post?.community ?? undefined);

    if (post && post.authorId !== userId) {
      await prisma.notification.create({
        data: {
          receiverId: post.authorId,
          senderId: userId,
          type: "YAY",
          title: "New Yay",
          body: "Someone yayed your post",
          data: { postId },
        },
      });
    }

    const count = await prisma.yay.count({ where: { postId } });
    return { yayCount: count };
  }

  // Remove yay
  async removeYay(postId: string, userId: string): Promise<{ yayCount: number }> {
    await prisma.yay.deleteMany({ where: { userId, postId } });
    const count = await prisma.yay.count({ where: { postId } });
    return { yayCount: count };
  }

  // Nay (dislike) a post
  async nay(postId: string, userId: string): Promise<{ nayCount: number }> {
    const existingYay = await prisma.yay.findFirst({
      where: { userId, postId },
    });

    if (existingYay) {
      await prisma.yay.delete({ where: { id: existingYay.id } });
    }

    const existingNay = await prisma.nay.findFirst({
      where: { userId, postId },
    });

    if (existingNay) throw new AppError("Already nayed", 400);

    await prisma.nay.create({ data: { userId, postId } });
    const postForNay = await prisma.post.findUnique({ where: { id: postId }, select: { community: { select: { id: true, name: true } } } });
    blockchain.nay(userId, postId, 'post', postForNay?.community ?? undefined);

    const count = await prisma.nay.count({ where: { postId } });
    return { nayCount: count };
  }

  // Remove nay
  async removeNay(postId: string, userId: string): Promise<{ nayCount: number }> {
    await prisma.nay.deleteMany({ where: { userId, postId } });
    const count = await prisma.nay.count({ where: { postId } });
    return { nayCount: count };
  }

  // Bookmark post
  async bookmark(postId: string, userId: string): Promise<void> {
    // ✅ prevent duplicates (Mongo-safe)
    const existing = await prisma.bookmark.findFirst({
      where: { userId, postId },
    });

    if (!existing) {
      await prisma.bookmark.create({ data: { userId, postId } });
    }
  }

  // Remove bookmark
  async removeBookmark(postId: string, userId: string): Promise<void> {
    await prisma.bookmark.deleteMany({ where: { userId, postId } });
  }

  // Share post
  async share(postId: string, userId: string, comment?: string): Promise<void> {
    await prisma.share.create({ data: { userId, postId } });

    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: { authorId: true },
    });

    if (post && post.authorId !== userId) {
      await prisma.notification.create({
        data: {
          receiverId: post.authorId,
          senderId: userId,
          type: "SHARE",
          title: "Post Shared",
          body: "Someone shared your post",
          data: { postId },
        },
      });
    }
  }

  // Get bookmarked posts
  async getBookmarks(userId: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [bookmarks, total] = await Promise.all([
      prisma.bookmark.findMany({
        where: { userId, postId: { not: null } },
        include: {
          post: {
            include: {
              author: true,
              _count: {
                select: { yays: true, nays: true, comments: true, shares: true },
              },
            },
          },
        },
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.bookmark.count({ where: { userId, postId: { not: null } } }),
    ]);

    const posts = await Promise.all(
      bookmarks.filter((b) => b.post).map((b) => this.formatPost(b.post!, userId))
    );

    return {
      data: posts,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // Helper to format post response
  private async formatPost(post: any, currentUserId?: string): Promise<FeedItem> {
    let hasYayed = false;
    let hasNayed = false;
    let hasBookmarked = false;

    if (currentUserId) {
      const [yay, nay, bookmark] = await Promise.all([
        prisma.yay.findFirst({ where: { userId: currentUserId, postId: post.id } }),
        prisma.nay.findFirst({ where: { userId: currentUserId, postId: post.id } }),
        prisma.bookmark.findFirst({ where: { userId: currentUserId, postId: post.id } }),
      ]);

      hasYayed = !!yay;
      hasNayed = !!nay;
      hasBookmarked = !!bookmark;
    }

    const author =
      post.isAnonymous
        ? makeAnonymousUser({ createdAt: post.createdAt })
        : sanitizeUserWithContext(
            post.author,
            post.postType === "SPONSORED" ? "sponsored" : "standard"
          );

    return {
      type: "post",
      id: post.id,
      author,
      content: post.content,
      postType: post.postType,
      mediaUrls: post.mediaUrls,
      mediaTypes: post.mediaTypes,
      visibility: post.visibility,
      isAnonymous: post.isAnonymous,
      viewCount: post.viewCount,
      yayCount: post._count?.yays ?? 0,
      nayCount: post._count?.nays ?? 0,
      commentCount: post._count?.comments ?? 0,
      shareCount: post._count?.shares ?? 0,
      hasYayed,
      hasNayed,
      hasBookmarked,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
    };
  }
}

export const postService = new PostService();
