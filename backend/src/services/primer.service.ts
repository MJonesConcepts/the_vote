import prisma from "../config/database.js";
import config from "../config/index.js";
import { CreatePrimerRequest, FeedItem } from "../types/index.js";
import { blockchain } from "./blockchain.service.js";
import {
  sanitizeUser,
  AppError,
  parsePagination,
  createPaginationMeta,
  extractHashtags,
  extractMentions,
  sanitizeUserWithContext,
  makeAnonymousUser,
} from "../utils/helpers.js";
import { socketService } from "./socket.service.js";

export class PrimerService {
  private async assertCommunityMember(communityId: string | null | undefined, userId: string) {
    if (!communityId) return;
    const membership = await prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    if (!membership || membership.status !== "APPROVED") throw new AppError("Not an approved community member", 403);
  }

  private ensureEditable(primer: any) {
    const yayCount = Number(primer?._count?.yays ?? 0);
    if (yayCount >= config.voting.primerYayThreshold) {
      throw new AppError(
        `Primer is locked after ${config.voting.primerYayThreshold} yays`,
        400
      );
    }
    if (primer?.status && primer.status !== "ACTIVE") {
      throw new AppError("Primer can no longer be edited", 400);
    }
    if (primer?.isArchived) {
      throw new AppError("Primer is archived", 400);
    }
  }

  // Create primer
  async create(userId: string, data: CreatePrimerRequest): Promise<FeedItem> {
    const hashtags = extractHashtags(data.content);
    const mentions = extractMentions(data.content);

    const primer = await prisma.primer.create({
      data: {
        authorId: userId,
        title: data.title,
        content: data.content,
        mediaUrls: data.mediaUrls || [],
        mediaTypes: data.mediaTypes || [],
        category: data.category as any,
        tags: data.tags || [],
        options: Array.isArray(data.options) ? data.options : [],
        status: "ACTIVE",
        visibility: (data.visibility as any) || "PUBLIC",
        isAnonymous: data.isAnonymous || false,
        allowTextResponse: data.allowTextResponse || false,
        votingPeriodDays: data.votingPeriodDays ?? 42,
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
    // HASHTAGS (join table)
    // -----------------------------
    if (hashtags.length > 0) {
      for (const tag of hashtags) {
        const hashtag = await prisma.hashtag.upsert({
          where: { tag },
          update: { usageCount: { increment: 1 } },
          create: { tag, usageCount: 1 },
        });

        // Mongo-safe: prevent duplicate join row
        const exists = await prisma.primerHashtag.findFirst({
          where: { primerId: primer.id, hashtagId: hashtag.id },
        });

        if (!exists) {
          await prisma.primerHashtag.create({
            data: {
              primerId: primer.id,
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
          },
        });

        await prisma.notification.create({
          data: {
            receiverId: mentionedUser.id,
            senderId: userId,
            type: "MENTION",
            title: "New Mention",
            body: "You were mentioned in a primer",
            data: { primerId: primer.id },
          },
        });
      }
    }

    blockchain.primerCreated(primer.id, userId, data.title || primer.id);
    return this.formatPrimer(primer, userId);
  }

  // Get primer by ID
  async getById(primerId: string, currentUserId?: string): Promise<FeedItem> {
    const primer = await prisma.primer.findUnique({
      where: { id: primerId },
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

    if (!primer) throw new AppError("Primer not found", 404);

    await prisma.primer.update({
      where: { id: primerId },
      data: { viewCount: { increment: 1 } },
    });

    return this.formatPrimer(primer, currentUserId);
  }

  // Get primers feed
  async getFeed(currentUserId?: string, page?: number, limit?: number, category?: string) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const whereClause: any = {
      status: "ACTIVE",
      isArchived: false,
      visibility: "PUBLIC",
      communityId: null,
    };

    if (category) whereClause.category = category;

    const [primers, total] = await Promise.all([
      prisma.primer.findMany({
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
      prisma.primer.count({ where: whereClause }),
    ]);

    return {
      data: await Promise.all(primers.map((p) => this.formatPrimer(p, currentUserId))),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async getByUser(
    userId: string,
    currentUserId?: string,
    page?: number,
    limit?: number
  ) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const isOwner = currentUserId === userId;
    const whereClause: any = {
      authorId: userId,
      status: "ACTIVE",
      isArchived: false,
      communityId: null,
      ...(isOwner
        ? {}
        : {
            visibility: "PUBLIC",
          }),
    };

    const [primers, total] = await Promise.all([
      prisma.primer.findMany({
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
      prisma.primer.count({ where: whereClause }),
    ]);

    return {
      data: await Promise.all(primers.map((p) => this.formatPrimer(p, currentUserId))),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async update(
    primerId: string,
    userId: string,
    data: Partial<CreatePrimerRequest>
  ): Promise<FeedItem> {
    const primer = await prisma.primer.findUnique({
      where: { id: primerId },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    if (!primer) throw new AppError("Primer not found", 404);
    if (primer.authorId !== userId) throw new AppError("Not authorized", 403);
    this.ensureEditable(primer);

    const updated = await prisma.primer.update({
      where: { id: primerId },
      data: {
        title: data.title ?? primer.title,
        content: data.content ?? primer.content,
        category: (data.category as any) ?? primer.category,
        tags: data.tags ?? primer.tags,
        mediaUrls: data.mediaUrls ?? primer.mediaUrls,
        mediaTypes: data.mediaTypes ?? primer.mediaTypes,
        options: Array.isArray(data.options) ? data.options : (primer.options as any),
        visibility: (data.visibility as any) ?? primer.visibility,
        isAnonymous: typeof data.isAnonymous === "boolean" ? data.isAnonymous : primer.isAnonymous,
        allowTextResponse:
          typeof data.allowTextResponse === "boolean" ? data.allowTextResponse : primer.allowTextResponse,
      },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    return this.formatPrimer(updated, userId);
  }

  async archive(primerId: string, userId: string): Promise<FeedItem> {
    const primer = await prisma.primer.findUnique({
      where: { id: primerId },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    if (!primer) throw new AppError("Primer not found", 404);
    if (primer.authorId !== userId) throw new AppError("Not authorized", 403);
    this.ensureEditable(primer);

    const updated = await prisma.primer.update({
      where: { id: primerId },
      data: {
        status: "ARCHIVED",
        isArchived: true,
        archivedAt: new Date(),
      },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    return this.formatPrimer(updated, userId);
  }

  async delete(primerId: string, userId: string): Promise<void> {
    const primer = await prisma.primer.findUnique({
      where: { id: primerId },
      include: { _count: { select: { yays: true } } },
    });
    if (!primer) throw new AppError("Primer not found", 404);
    if (primer.authorId !== userId) throw new AppError("Not authorized", 403);
    this.ensureEditable(primer);

    await prisma.primer.delete({ where: { id: primerId } });
  }

  /**
   * Yay (like) a primer
   * - Mutual exclusive with nay
   * - When yays >= configured threshold -> convert to proposition (1:1)
   */
  async yay(primerId: string, userId: string): Promise<{
    yayed: boolean;
    yayCount: number;
    converted?: boolean;
    propositionId?: string;
  }> {
    const primer = await prisma.primer.findUnique({ where: { id: primerId }, select: { communityId: true } });
    if (!primer) throw new AppError("Primer not found", 404);
    await this.assertCommunityMember(primer.communityId, userId);

    const existingYay = await prisma.yay.findFirst({
      where: { userId, primerId },
    });

    if (existingYay) {
      await prisma.yay.delete({ where: { id: existingYay.id } });
      const yayCount = await prisma.yay.count({ where: { primerId } });
      return { yayed: false, yayCount };
    }

    // Remove any existing nay
    await prisma.nay.deleteMany({ where: { userId, primerId } });

    // Add yay
    await prisma.yay.create({ data: { userId, primerId } });
    blockchain.yay(userId, primerId, 'primer');

    const yayCount = await prisma.yay.count({ where: { primerId } });

    if (yayCount >= config.voting.primerYayThreshold) {
      const proposition = await this.convertPrimerToProposition(primerId);
      return {
        yayed: true,
        yayCount,
        converted: true,
        propositionId: proposition.id,
      };
    }

    return { yayed: true, yayCount };
  }

  async convertToProposition(primerId: string): Promise<{ converted: true; propositionId: string }> {
    const yayCount = await prisma.yay.count({ where: { primerId } });
    if (yayCount < config.voting.primerYayThreshold) {
      throw new AppError(
        `Primer needs at least ${config.voting.primerYayThreshold} yays before conversion`,
        400
      );
    }

    const proposition = await this.convertPrimerToProposition(primerId);
    return { converted: true, propositionId: proposition.id };
  }

  async removeYay(primerId: string, userId: string): Promise<{ yayCount: number }> {
    const primer = await prisma.primer.findUnique({ where: { id: primerId }, select: { communityId: true } });
    await this.assertCommunityMember(primer?.communityId, userId);
    await prisma.yay.deleteMany({ where: { userId, primerId } });
    const yayCount = await prisma.yay.count({ where: { primerId } });
    return { yayCount };
  }

  async nay(primerId: string, userId: string): Promise<{ nayed: boolean; nayCount: number }> {
    const primer = await prisma.primer.findUnique({ where: { id: primerId }, select: { communityId: true } });
    if (!primer) throw new AppError("Primer not found", 404);
    await this.assertCommunityMember(primer.communityId, userId);

    const existingYay = await prisma.yay.findFirst({ where: { userId, primerId } });
    if (existingYay) await prisma.yay.delete({ where: { id: existingYay.id } });

    const existingNay = await prisma.nay.findFirst({ where: { userId, primerId } });
    if (existingNay) throw new AppError("Already nayed", 400);

    await prisma.nay.create({ data: { userId, primerId } });
    blockchain.nay(userId, primerId, 'primer');

    const nayCount = await prisma.nay.count({ where: { primerId } });
    return { nayed: true, nayCount };
  }

  async removeNay(primerId: string, userId: string): Promise<{ nayCount: number }> {
    const primer = await prisma.primer.findUnique({ where: { id: primerId }, select: { communityId: true } });
    await this.assertCommunityMember(primer?.communityId, userId);
    await prisma.nay.deleteMany({ where: { userId, primerId } });
    const nayCount = await prisma.nay.count({ where: { primerId } });
    return { nayCount };
  }

  private async convertPrimerToProposition(primerId: string) {
    return prisma.$transaction(async (tx) => {
      const primer = await tx.primer.findUnique({
        where: { id: primerId },
        include: { author: true },
      });

      if (!primer) throw new AppError("Primer not found", 404);

      const existing = await tx.proposition.findFirst({
        where: { primerId: primer.id },
      });

      if (existing) return existing;

      if (primer.isArchived || primer.status !== "ACTIVE") {
        throw new AppError("Primer can no longer be converted", 400);
      }

      const proposition = await this.createPropositionFromPrimerTx(tx, primer);
      return proposition;
    });
  }

  private async generatePropositionCodeTx(tx: any, communityId?: string | null): Promise<string> {
    if (communityId) {
      const counter = await tx.propositionCounter.upsert({
        where: { id: "community-proposition-counter" },
        update: { lastNumber: { increment: 1 } },
        create: { id: "community-proposition-counter", lastNumber: 1 },
      });
      return `MP#${counter.lastNumber.toString().padStart(7, "0")}`;
    }

    const counter = await tx.propositionCounter.upsert({
      where: { id: "proposition-counter" },
      update: { lastNumber: { increment: 1 } },
      create: { id: "proposition-counter", lastNumber: 1 },
    });

    const number = counter.lastNumber.toString().padStart(7, "0");
    return `CP#${number}`;
  }

  private async createPropositionFromPrimerTx(tx: any, primer: any) {
    const days = primer.votingPeriodDays ?? config.voting.propositionVotingPeriodDays;
    const votingEndsAt = new Date();
    votingEndsAt.setDate(votingEndsAt.getDate() + days);
    const primerOptions =
      Array.isArray(primer.options) && primer.options.length >= 2
        ? primer.options
        : ["Yes", "No", "Unsure"];

    const propositionCode = await this.generatePropositionCodeTx(tx, primer.communityId);

    const proposition = await tx.proposition.create({
      data: {
        propositionCode,
        authorId: primer.authorId,
        primerId: primer.id,
        ...(primer.communityId ? { communityId: primer.communityId } : {}),
        title: primer.title,
        content: primer.content,
        mediaUrls: primer.mediaUrls,
        mediaTypes: primer.mediaTypes,
        category: primer.category,
        tags: primer.tags,
        visibility: primer.visibility,
        isAnonymous: primer.isAnonymous,
        allowTextResponse: primer.allowTextResponse || false,
        votingEndsAt,
        status: "VOTING",
        options: {
          create: primerOptions.map((text: string, order: number) => ({ text, order })),
        },
      },
    });

    await tx.primer.update({
      where: { id: primer.id },
      data: {
        status: "ARCHIVED",
        isArchived: true,
        archivedAt: new Date(),
      },
    });

    await tx.notification.create({
      data: {
        receiverId: primer.authorId,
        type: "PRIMER_CONVERTED",
        title: "Proposition Created!",
        body: `Your primer "${primer.title}" created proposition ${propositionCode} and is now open for voting!`,
        data: {
          primerId: primer.id,
          propositionId: proposition.id,
          propositionCode,
        },
      },
    });

    const yayers = await tx.yay.findMany({
      where: { primerId: primer.id },
      select: { userId: true },
    });

    for (const yayer of yayers) {
      if (yayer.userId !== primer.authorId) {
        await tx.notification.create({
          data: {
            receiverId: yayer.userId,
            type: "PROPOSITION_STARTING",
            title: "Voting Now Open",
            body: `A primer you supported is now a proposition: "${primer.title}"`,
            data: { propositionId: proposition.id },
          },
        });
      }
    }

    try {
      socketService.emitPrimerConverted(primer.id, proposition.id);
    } catch (error) {
      console.error("Socket emit error:", error);
    }

    return proposition;
  }

  private async formatPrimer(primer: any, currentUserId?: string): Promise<FeedItem> {
    let hasYayed = false;
    let hasNayed = false;
    let hasBookmarked = false;

    if (currentUserId) {
      const [yay, nay, bookmark] = await Promise.all([
        prisma.yay.findFirst({ where: { userId: currentUserId, primerId: primer.id } }),
        prisma.nay.findFirst({ where: { userId: currentUserId, primerId: primer.id } }),
        prisma.bookmark.findFirst({ where: { userId: currentUserId, primerId: primer.id } }),
      ]);

      hasYayed = !!yay;
      hasNayed = !!nay;
      hasBookmarked = !!bookmark;
    }

    return {
      type: "primer",
      id: primer.id,
      author: primer.isAnonymous
        ? makeAnonymousUser({ createdAt: primer.createdAt })
        : sanitizeUserWithContext(primer.author, "standard"),
      title: primer.title,
      content: primer.content,
      category: primer.category,
      tags: Array.isArray(primer.tags) ? primer.tags : [],
      mediaUrls: primer.mediaUrls,
      mediaTypes: primer.mediaTypes,
      options: Array.isArray(primer.options) ? primer.options : [],
      visibility: primer.visibility,
      isAnonymous: primer.isAnonymous,
      allowTextResponse: primer.allowTextResponse,
      viewCount: primer.viewCount,

      yayCount: primer._count?.yays ?? 0,
      nayCount: primer._count?.nays ?? 0,
      commentCount: primer._count?.comments ?? 0,
      shareCount: primer._count?.shares ?? 0,

      hasYayed,
      hasNayed,
      hasBookmarked,
      createdAt: primer.createdAt,
      updatedAt: primer.updatedAt,
    };
  }
}

export const primerService = new PrimerService();
