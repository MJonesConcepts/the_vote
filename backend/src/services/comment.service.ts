import prisma from "../config/database.js";
import { CreateCommentRequest } from "../types/index.js";
import { blockchain } from "./blockchain.service.js";
import {
  sanitizeUser,
  AppError,
  parsePagination,
  createPaginationMeta,
  extractMentions,
  sanitizeUserWithContext,
} from "../utils/helpers.js";
import type { Prisma } from "@prisma/client";

interface CommentResponse {
  id: string;
  author: any;
  content: string;
  mediaUrls: string[];
  parentId: string | null;
  yayCount: number;
  nayCount: number;
  replyCount: number;
  hasYayed?: boolean;
  hasNayed?: boolean;
  createdAt: Date;
  updatedAt: Date;
  replies?: CommentResponse[];
}

type CommentTarget =
  | { kind: "post"; id: string; notifyLabel: "postId" }
  | { kind: "primer"; id: string; notifyLabel: "primerId" }
  | { kind: "draft"; id: string; notifyLabel: "draftId" }
  | { kind: "proposition"; id: string; notifyLabel: "propositionId" }
  | { kind: "video"; id: string; notifyLabel: "videoId" };

export class CommentService {
  // -----------------------------
  // Create comments
  // -----------------------------

  async createOnPost(
    postId: string,
    userId: string,
    data: CreateCommentRequest,
  ): Promise<CommentResponse> {
    return this.createOnTarget({ kind: "post", id: postId, notifyLabel: "postId" }, userId, data);
  }

  async createOnPrimer(
    primerId: string,
    userId: string,
    data: CreateCommentRequest,
  ): Promise<CommentResponse> {
    return this.createOnTarget(
      { kind: "primer", id: primerId, notifyLabel: "primerId" },
      userId,
      data,
    );
  }

  async createOnDraft(
    draftId: string,
    userId: string,
    data: CreateCommentRequest,
  ): Promise<CommentResponse> {
    return this.createOnTarget(
      { kind: "draft", id: draftId, notifyLabel: "draftId" },
      userId,
      data,
    );
  }

  async createOnProposition(
    propositionId: string,
    userId: string,
    data: CreateCommentRequest,
  ): Promise<CommentResponse> {
    return this.createOnTarget(
      { kind: "proposition", id: propositionId, notifyLabel: "propositionId" },
      userId,
      data,
    );
  }

  async createOnVideo(
    videoId: string,
    userId: string,
    data: CreateCommentRequest,
  ): Promise<CommentResponse> {
    return this.createOnTarget(
      { kind: "video", id: videoId, notifyLabel: "videoId" },
      userId,
      data,
    );
  }

  private async createOnTarget(
    target: CommentTarget,
    userId: string,
    data: CreateCommentRequest,
  ): Promise<CommentResponse> {
    // 1) Confirm target exists + fetch its authorId for notification
    const targetRow = await this.getTargetOrThrow(target);

    // 2) Create comment
    const comment = await prisma.comment.create({
      data: {
        authorId: userId,
        content: data.content,
        mediaUrls: data.mediaUrls ?? [],
        parentId: data.parentId ?? null,
        isAnonymous: data.isAnonymous ?? false,

        // attach correct FK
        ...(target.kind === "post" ? { postId: target.id } : {}),
        ...(target.kind === "primer" ? { primerId: target.id } : {}),
        ...(target.kind === "draft" ? { draftId: target.id } : {}),
        ...(target.kind === "proposition" ? { propositionId: target.id } : {}),
        ...(target.kind === "video" ? { videoId: target.id } : {}),
      },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, replies: true } },
      },
    });

    // 3) Mentions (only for post comments in your original code; keep behavior consistent)
    if (target.kind === "post") {
      await this.processMentions({
        content: data.content,
        senderId: userId,
        postId: target.id,
        commentId: comment.id,
      });
    }

    // 4) Notify target author (post/primer/proposition author)
    if (targetRow.authorId !== userId) {
      await prisma.notification.create({
        data: {
          receiverId: targetRow.authorId,
          senderId: userId,
          type: "COMMENT",
          title: "New Comment",
          body: `Someone commented on your ${target.kind}`,
          data: {
            [target.notifyLabel]: target.id,
            commentId: comment.id,
          },
        },
      });
    }

    // 5) Notify parent comment author if reply
    if (data.parentId) {
      await this.notifyParentAuthorIfNeeded({
        parentId: data.parentId,
        senderId: userId,
        target,
        commentId: comment.id,
      });
    }

    blockchain.comment(comment.id, userId, target.id, target.kind, data.parentId ?? undefined, targetRow.community ?? undefined);
    return this.formatComment(comment, userId);
  }

  private async getTargetOrThrow(target: CommentTarget): Promise<{ id: string; authorId: string; community?: { id: string; name: string } | null }> {
    if (target.kind === "post") {
      const post = await prisma.post.findFirst({
        where: { id: target.id },
        select: { id: true, authorId: true, community: { select: { id: true, name: true } } },
      });
      if (!post) throw new AppError("Post not found", 404);
      return post;
    }

    if (target.kind === "primer") {
      const primer = await prisma.primer.findFirst({
        where: { id: target.id },
        select: { id: true, authorId: true },
      });
      if (!primer) throw new AppError("Primer not found", 404);
      return primer;
    }

    if (target.kind === "draft") {
      const draft = await prisma.draft.findFirst({
        where: { id: target.id },
        select: { id: true, authorId: true, community: { select: { id: true, name: true } } },
      });
      if (!draft) throw new AppError("Draft not found", 404);
      return draft;
    }

    if (target.kind === "proposition") {
      const proposition = await prisma.proposition.findFirst({
        where: { id: target.id },
        select: { id: true, authorId: true },
      });
      if (!proposition) throw new AppError("Proposition not found", 404);
      return proposition;
    }

    const video = await prisma.video.findFirst({
      where: { id: target.id },
      select: { id: true, uploaderId: true },
    });
    if (!video) throw new AppError("Video not found", 404);
    return { id: video.id, authorId: video.uploaderId };
  }

  private async processMentions(args: {
    content: string;
    senderId: string;
    postId: string;
    commentId: string;
  }) {
    const mentions = extractMentions(args.content);
    if (!mentions.length) return;

    const mentionedUsers = await prisma.user.findMany({
      where: { username: { in: mentions } },
      select: { id: true },
    });

    // Avoid double-notifying duplicates if extractMentions returns repeats
    const uniqueIds = [...new Set(mentionedUsers.map((u) => u.id))];

    for (const mentionedUserId of uniqueIds) {
      await prisma.mention.create({
        data: {
          userId: args.senderId,
          mentionedUserId,
        },
      });

      await prisma.notification.create({
        data: {
          receiverId: mentionedUserId,
          senderId: args.senderId,
          type: "MENTION",
          title: "New Mention",
          body: "You were mentioned in a comment",
          data: { postId: args.postId, commentId: args.commentId },
        },
      });
    }
  }

  private async notifyParentAuthorIfNeeded(args: {
    parentId: string;
    senderId: string;
    target: CommentTarget;
    commentId: string;
  }) {
    const parentComment = await prisma.comment.findFirst({
      where: { id: args.parentId },
      select: { authorId: true },
    });

    if (!parentComment) return;
    if (parentComment.authorId === args.senderId) return;

    await prisma.notification.create({
      data: {
        receiverId: parentComment.authorId,
        senderId: args.senderId,
        type: "COMMENT",
        title: "New Reply",
        body: "Someone replied to your comment",
        data: {
          [args.target.notifyLabel]: args.target.id,
          commentId: args.commentId,
          parentId: args.parentId,
        },
      },
    });
  }

  // -----------------------------
  // Read comments (top-level + preview replies)
  // -----------------------------

  async getPostComments(postId: string, userId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const topLevelWhere: Prisma.CommentWhereInput = {
      postId: { equals: postId },
      parentId: null,
      };

    const [comments, total] = await Promise.all([
      prisma.comment.findMany({
        where: topLevelWhere,
        include: {
          author: true,
          _count: { select: { yays: true, nays: true, replies: true } },
          replies: {
            include: {
              author: true,
              _count: { select: { yays: true, nays: true, replies: true } },
            },
            orderBy: { createdAt: "asc" },
            take: 3,
          },
        },
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.comment.count({ where: topLevelWhere }),
    ]);

    const formatted = await Promise.all(comments.map((c) => this.formatCommentWithReplies(c, userId)));

    return {
      data: formatted,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async getPrimerComments(primerId: string, userId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [comments, total] = await Promise.all([
      prisma.comment.findMany({
        where: { primerId, parentId: null },
        include: {
          author: true,
          _count: { select: { yays: true, nays: true, replies: true } },
          replies: {
            include: {
              author: true,
              _count: { select: { yays: true, nays: true, replies: true } },
            },
            orderBy: { createdAt: "asc" },
            take: 3,
          },
        },
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.comment.count({ where: { primerId, parentId: null } }),
    ]);

    const formatted = await Promise.all(comments.map((c) => this.formatCommentWithReplies(c, userId)));

    return {
      data: formatted,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async getDraftComments(draftId: string, userId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [comments, total] = await Promise.all([
      prisma.comment.findMany({
        where: { draftId, parentId: null },
        include: {
          author: true,
          _count: { select: { yays: true, nays: true, replies: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.comment.count({ where: { draftId, parentId: null } }),
    ]);

    return {
      data: await Promise.all(comments.map((c) => this.formatComment(c, userId))),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async getPropositionComments(propositionId: string, userId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [comments, total] = await Promise.all([
      prisma.comment.findMany({
        where: { propositionId, parentId: null },
        include: {
          author: true,
          _count: { select: { yays: true, nays: true, replies: true } },
          replies: {
            include: {
              author: true,
              _count: { select: { yays: true, nays: true, replies: true } },
            },
            orderBy: { createdAt: "asc" },
            take: 3,
          },
        },
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.comment.count({ where: { propositionId, parentId: null } }),
    ]);

    const formatted = await Promise.all(comments.map((c) => this.formatCommentWithReplies(c, userId)));

    return {
      data: formatted,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async getVideoComments(videoId: string, userId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [comments, total] = await Promise.all([
      prisma.comment.findMany({
        where: { videoId, parentId: null },
        include: {
          author: true,
          _count: { select: { yays: true, nays: true, replies: true } },
          replies: {
            include: {
              author: true,
              _count: { select: { yays: true, nays: true, replies: true } },
            },
            orderBy: { createdAt: "asc" },
            take: 3,
          },
        },
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.comment.count({ where: { videoId, parentId: null } }),
    ]);

    const formatted = await Promise.all(comments.map((c) => this.formatCommentWithReplies(c, userId)));

    return {
      data: formatted,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async getReplies(commentId: string, userId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [replies, total] = await Promise.all([
      prisma.comment.findMany({
        where: { parentId: commentId },
        include: {
          author: true,
          _count: { select: { yays: true, nays: true, replies: true } },
        },
        skip,
        take,
        orderBy: { createdAt: "asc" },
      }),
      prisma.comment.count({ where: { parentId: commentId } }),
    ]);

    const formatted = await Promise.all(replies.map((r) => this.formatComment(r, userId)));

    return {
      data: formatted,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // -----------------------------
  // Mutations
  // -----------------------------

  async delete(commentId: string, userId: string): Promise<void> {
    const comment = await prisma.comment.findFirst({ where: { id: commentId } });
    if (!comment) throw new AppError("Comment not found", 404);
    if (comment.authorId !== userId) throw new AppError("Not authorized", 403);

    await prisma.comment.delete({ where: { id: commentId } });
  }

  async yay(commentId: string, userId: string): Promise<{ yayCount: number }> {
    const existingNay = await prisma.nay.findFirst({ where: { userId, commentId } });
    if (existingNay) await prisma.nay.delete({ where: { id: existingNay.id } });

    const existingYay = await prisma.yay.findFirst({ where: { userId, commentId } });
    if (existingYay) throw new AppError("Already yayed", 400);

    await prisma.yay.create({ data: { userId, commentId } });
    blockchain.yay(userId, commentId, 'comment');

    const count = await prisma.yay.count({ where: { commentId } });
    return { yayCount: count };
  }

  async removeYay(commentId: string, userId: string): Promise<{ yayCount: number }> {
    await prisma.yay.deleteMany({ where: { userId, commentId } });

    const count = await prisma.yay.count({ where: { commentId } });
    return { yayCount: count };
  }

  async nay(commentId: string, userId: string): Promise<{ nayCount: number }> {
    const existingYay = await prisma.yay.findFirst({ where: { userId, commentId } });
    if (existingYay) await prisma.yay.delete({ where: { id: existingYay.id } });

    const existingNay = await prisma.nay.findFirst({ where: { userId, commentId } });
    if (existingNay) throw new AppError("Already nayed", 400);

    await prisma.nay.create({ data: { userId, commentId } });
    blockchain.nay(userId, commentId, 'comment');

    const count = await prisma.nay.count({ where: { commentId } });
    return { nayCount: count };
  }

  async removeNay(commentId: string, userId: string): Promise<{ nayCount: number }> {
    await prisma.nay.deleteMany({ where: { userId, commentId } });

    const count = await prisma.nay.count({ where: { commentId } });
    return { nayCount: count };
  }

  // -----------------------------
  // Formatters
  // -----------------------------

  private async formatComment(comment: any, userId?: string): Promise<CommentResponse> {
    let hasYayed = false;
    let hasNayed = false;

    if (userId) {
      const [yayRow, nayRow] = await Promise.all([
        prisma.yay.findFirst({ where: { userId, commentId: comment.id } }),
        prisma.nay.findFirst({ where: { userId, commentId: comment.id } }),
      ]);
      hasYayed = !!yayRow;
      hasNayed = !!nayRow;
    }

    return {
      id: comment.id,
      author: comment.isAnonymous
        ? { id: "anonymous", username: "anonymous", displayName: "Anonymous", avatar: null }
        : sanitizeUserWithContext(comment.author, "standard"),
      content: comment.content,
      mediaUrls: comment.mediaUrls ?? [],
      parentId: comment.parentId ?? null,
      yayCount: comment?._count?.yays ?? 0,
      nayCount: comment?._count?.nays ?? 0,
      replyCount: comment?._count?.replies ?? 0,
      hasYayed,
      hasNayed,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt,
    };
  }

  private async formatCommentWithReplies(comment: any, userId?: string): Promise<CommentResponse> {
    const formatted = await this.formatComment(comment, userId);

    if (comment.replies?.length) {
      formatted.replies = await Promise.all(comment.replies.map((r: any) => this.formatComment(r, userId)));
    }

    return formatted;
  }
}

export const commentService = new CommentService();
