import prisma from "../config/database.js";
import config from "../config/index.js";
import { CreateDraftRequest, FeedItem } from "../types/index.js";
import { blockchain } from "./blockchain.service.js";
import {
  AppError,
  parsePagination,
  createPaginationMeta,
  extractHashtags,
  extractMentions,
  sanitizeUserWithContext,
  makeAnonymousUser,
} from "../utils/helpers.js";

export class DraftService {
  private async assertCommunityMember(communityId: string | null | undefined, userId: string) {
    if (!communityId) return;
    const membership = await prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    if (!membership || membership.status !== "APPROVED") throw new AppError("Not an approved community member", 403);
  }

  private ensureEditable(draft: any) {
    const yayCount = Number(draft?._count?.yays ?? 0);
    if (yayCount >= config.voting.primerYayThreshold) {
      throw new AppError(
        `Draft is locked after ${config.voting.primerYayThreshold} yays`,
        400
      );
    }
    if (draft?.status && draft.status !== "ACTIVE") {
      throw new AppError("Draft can no longer be edited", 400);
    }
    if (draft?.isArchived) {
      throw new AppError("Draft is archived", 400);
    }
  }

  async create(userId: string, data: CreateDraftRequest): Promise<FeedItem> {
    const hashtags = extractHashtags(data.content);
    const mentions = extractMentions(data.content);

    const draft = await prisma.draft.create({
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
        visibility: data.communityId ? "COMMUNITY" : ((data.visibility as any) || "PUBLIC"),
        isAnonymous: data.isAnonymous || false,
        allowTextResponse: data.allowTextResponse || false,
        votingPeriodDays: data.votingPeriodDays ?? 42,
        yayThreshold: data.yayThreshold ?? 10,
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

    if (hashtags.length > 0) {
      for (const tag of hashtags) {
        const hashtag = await prisma.hashtag.upsert({
          where: { tag },
          update: { usageCount: { increment: 1 } },
          create: { tag, usageCount: 1 },
        });

        const exists = await prisma.draftHashtag.findFirst({
          where: { draftId: draft.id, hashtagId: hashtag.id },
        });

        if (!exists) {
          await prisma.draftHashtag.create({
            data: {
              draftId: draft.id,
              hashtagId: hashtag.id,
            },
          });
        }
      }
    }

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
            body: "You were mentioned in a draft",
            data: { draftId: draft.id },
          },
        });
      }
    }

    let communityInfo: { id: string; name: string } | undefined;
    if (data.communityId) {
      const c = await prisma.community.findUnique({ where: { id: data.communityId }, select: { id: true, name: true } });
      if (c) communityInfo = c;
    }
    blockchain.draftCreated(draft.id, userId, data.title || draft.id, communityInfo);
    return this.formatDraft(draft, userId);
  }

  async getById(draftId: string, currentUserId?: string): Promise<FeedItem> {
    const draft = await prisma.draft.findUnique({
      where: { id: draftId },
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

    if (!draft) throw new AppError("Draft not found", 404);

    await prisma.draft.update({
      where: { id: draftId },
      data: { viewCount: { increment: 1 } },
    });

    return this.formatDraft(draft, currentUserId);
  }

  async getFeed(currentUserId?: string, page?: number, limit?: number, category?: string) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const whereClause: any = {
      status: "ACTIVE",
      isArchived: false,
      visibility: "PUBLIC",
      communityId: null,
    };

    if (category) whereClause.category = category;

    const [drafts, total] = await Promise.all([
      prisma.draft.findMany({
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
      prisma.draft.count({ where: whereClause }),
    ]);

    return {
      data: await Promise.all(drafts.map((d) => this.formatDraft(d, currentUserId))),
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

    const [drafts, total] = await Promise.all([
      prisma.draft.findMany({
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
      prisma.draft.count({ where: whereClause }),
    ]);

    return {
      data: await Promise.all(drafts.map((d) => this.formatDraft(d, currentUserId))),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async update(
    draftId: string,
    userId: string,
    data: Partial<CreateDraftRequest>
  ): Promise<FeedItem> {
    const draft = await prisma.draft.findUnique({
      where: { id: draftId },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    if (!draft) throw new AppError("Draft not found", 404);
    if (draft.authorId !== userId) throw new AppError("Not authorized", 403);
    this.ensureEditable(draft);

    const updated = await prisma.draft.update({
      where: { id: draftId },
      data: {
        title: data.title ?? draft.title,
        content: data.content ?? draft.content,
        category: (data.category as any) ?? draft.category,
        tags: data.tags ?? draft.tags,
        mediaUrls: data.mediaUrls ?? draft.mediaUrls,
        mediaTypes: data.mediaTypes ?? draft.mediaTypes,
        options: Array.isArray(data.options) ? data.options : (draft.options as any),
        visibility: (data.visibility as any) ?? draft.visibility,
        isAnonymous: typeof data.isAnonymous === "boolean" ? data.isAnonymous : draft.isAnonymous,
        allowTextResponse:
          typeof data.allowTextResponse === "boolean" ? data.allowTextResponse : draft.allowTextResponse,
      },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    return this.formatDraft(updated, userId);
  }

  async archive(draftId: string, userId: string): Promise<FeedItem> {
    const draft = await prisma.draft.findUnique({
      where: { id: draftId },
      include: {
        author: true,
        _count: { select: { yays: true, nays: true, comments: true, shares: true } },
      },
    });

    if (!draft) throw new AppError("Draft not found", 404);
    if (draft.authorId !== userId) throw new AppError("Not authorized", 403);
    this.ensureEditable(draft);

    const updated = await prisma.draft.update({
      where: { id: draftId },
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

    return this.formatDraft(updated, userId);
  }

  async delete(draftId: string, userId: string): Promise<void> {
    const draft = await prisma.draft.findUnique({
      where: { id: draftId },
      include: { _count: { select: { yays: true } } },
    });
    if (!draft) throw new AppError("Draft not found", 404);
    if (draft.authorId !== userId) throw new AppError("Not authorized", 403);
    this.ensureEditable(draft);

    await prisma.draft.delete({ where: { id: draftId } });
  }

  async yay(draftId: string, userId: string): Promise<{
    yayed: boolean;
    yayCount: number;
    converted?: boolean;
    propositionId?: string;
  }> {
    const draftForAccess = await prisma.draft.findUnique({ where: { id: draftId }, select: { communityId: true } });
    if (!draftForAccess) throw new AppError("Draft not found", 404);
    await this.assertCommunityMember(draftForAccess.communityId, userId);

    const existingYay = await prisma.yay.findFirst({
      where: { userId, draftId },
    });

    if (existingYay) {
      await prisma.yay.delete({ where: { id: existingYay.id } });
      const yayCount = await prisma.yay.count({ where: { draftId } });
      return { yayed: false, yayCount };
    }

    await prisma.nay.deleteMany({ where: { userId, draftId } });
    await prisma.yay.create({ data: { userId, draftId } });
    const draftForYay = await prisma.draft.findUnique({ where: { id: draftId }, select: { yayThreshold: true, community: { select: { id: true, name: true } } } });
    blockchain.yay(userId, draftId, 'draft', draftForYay?.community ?? undefined);

    const yayCount = await prisma.yay.count({ where: { draftId } });
    const threshold = draftForYay?.yayThreshold ?? config.voting.primerYayThreshold;

    if (yayCount >= threshold) {
      const proposition = await this.convertDraftToProposition(draftId);
      return {
        yayed: true,
        yayCount,
        converted: true,
        propositionId: proposition.id,
      };
    }

    return { yayed: true, yayCount };
  }

  async convertToProposition(draftId: string): Promise<{ converted: true; propositionId: string }> {
    const draft = await prisma.draft.findUnique({ where: { id: draftId }, select: { yayThreshold: true } });
    const threshold = draft?.yayThreshold ?? config.voting.primerYayThreshold;
    const yayCount = await prisma.yay.count({ where: { draftId } });
    if (yayCount < threshold) {
      throw new AppError(
        `Draft needs at least ${threshold} yays before conversion`,
        400
      );
    }

    const proposition = await this.convertDraftToProposition(draftId);
    return { converted: true, propositionId: proposition.id };
  }

  async removeYay(draftId: string, userId: string): Promise<{ yayCount: number }> {
    const draft = await prisma.draft.findUnique({ where: { id: draftId }, select: { communityId: true } });
    await this.assertCommunityMember(draft?.communityId, userId);
    await prisma.yay.deleteMany({ where: { userId, draftId } });
    const yayCount = await prisma.yay.count({ where: { draftId } });
    return { yayCount };
  }

  async nay(draftId: string, userId: string): Promise<{ nayed: boolean; nayCount: number }> {
    const draft = await prisma.draft.findUnique({ where: { id: draftId }, select: { communityId: true } });
    if (!draft) throw new AppError("Draft not found", 404);
    await this.assertCommunityMember(draft.communityId, userId);

    const existingYay = await prisma.yay.findFirst({ where: { userId, draftId } });
    if (existingYay) await prisma.yay.delete({ where: { id: existingYay.id } });

    const existingNay = await prisma.nay.findFirst({ where: { userId, draftId } });
    if (existingNay) throw new AppError("Already nayed", 400);

    await prisma.nay.create({ data: { userId, draftId } });
    const draftForNay = await prisma.draft.findUnique({ where: { id: draftId }, select: { community: { select: { id: true, name: true } } } });
    blockchain.nay(userId, draftId, 'draft', draftForNay?.community ?? undefined);

    const nayCount = await prisma.nay.count({ where: { draftId } });
    return { nayed: true, nayCount };
  }

  async removeNay(draftId: string, userId: string): Promise<{ nayCount: number }> {
    const draft = await prisma.draft.findUnique({ where: { id: draftId }, select: { communityId: true } });
    await this.assertCommunityMember(draft?.communityId, userId);
    await prisma.nay.deleteMany({ where: { userId, draftId } });
    const nayCount = await prisma.nay.count({ where: { draftId } });
    return { nayCount };
  }

  private async convertDraftToProposition(draftId: string) {
    return prisma.$transaction(async (tx) => {
      const draft = await tx.draft.findUnique({
        where: { id: draftId },
        include: { author: true },
      });

      if (!draft) throw new AppError("Draft not found", 404);
      if (draft.isArchived || draft.status !== "ACTIVE") {
        throw new AppError("Draft can no longer be converted", 400);
      }

      const primer = await tx.primer.create({
        data: {
          authorId: draft.authorId,
          title: draft.title ?? '',
          content: draft.content,
          mediaUrls: draft.mediaUrls,
          mediaTypes: draft.mediaTypes,
          category: draft.category,
          tags: draft.tags,
          options: draft.options as any,
          visibility: draft.visibility,
          isAnonymous: draft.isAnonymous,
          allowTextResponse: draft.allowTextResponse || false,
        },
      });

      // Carry communityId from draft so the proposition inherits it
      const primerWithCommunity = { ...primer, communityId: draft.communityId };
      const proposition = await this.createPropositionFromPrimerTx(tx, primerWithCommunity);

      await tx.draft.update({
        where: { id: draft.id },
        data: {
          status: "ARCHIVED",
          isArchived: true,
          archivedAt: new Date(),
        },
      });

      const yayers = await tx.yay.findMany({
        where: { draftId: draft.id },
        select: { userId: true },
      });

      for (const yayer of yayers) {
        if (yayer.userId !== draft.authorId) {
          await tx.notification.create({
            data: {
              receiverId: yayer.userId,
              type: "PROPOSITION_STARTING",
              title: "Voting Now Open",
              body: `A draft you supported is now a proposition: "${draft.title}"`,
              data: { propositionId: proposition.id },
            },
          });
        }
      }

      await tx.notification.create({
        data: {
          receiverId: draft.authorId,
          type: "PRIMER_CONVERTED",
          title: "Proposition Created!",
          body: `Your draft "${draft.title}" created proposition ${proposition.propositionCode} and is now open for voting!`,
          data: {
            primerId: primer.id,
            propositionId: proposition.id,
            propositionCode: proposition.propositionCode,
          },
        },
      });

      return proposition;
    });
  }

  private async generatePropositionCodeTx(tx: any, communityId?: string): Promise<string> {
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
    return `AP#${counter.lastNumber.toString().padStart(7, "0")}`;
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
        ...(primer.communityId ? { communityId: primer.communityId } : {}),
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

    return proposition;
  }

  private async formatDraft(draft: any, currentUserId?: string): Promise<FeedItem> {
    let hasYayed = false;
    let hasNayed = false;
    let hasBookmarked = false;

    if (currentUserId) {
      const [yay, nay, bookmark] = await Promise.all([
        prisma.yay.findFirst({ where: { userId: currentUserId, draftId: draft.id } }),
        prisma.nay.findFirst({ where: { userId: currentUserId, draftId: draft.id } }),
        prisma.bookmark.findFirst({ where: { userId: currentUserId, draftId: draft.id } }),
      ]);

      hasYayed = !!yay;
      hasNayed = !!nay;
      hasBookmarked = !!bookmark;
    }

    return {
      type: "draft",
      id: draft.id,
      author: draft.isAnonymous
        ? makeAnonymousUser({ createdAt: draft.createdAt })
        : sanitizeUserWithContext(draft.author, "standard"),
      title: draft.title,
      content: draft.content,
      category: draft.category,
      tags: Array.isArray(draft.tags) ? draft.tags : [],
      mediaUrls: draft.mediaUrls,
      mediaTypes: draft.mediaTypes,
      options: Array.isArray(draft.options) ? draft.options : [],
      visibility: draft.visibility,
      isAnonymous: draft.isAnonymous,
      allowTextResponse: draft.allowTextResponse,
      viewCount: draft.viewCount,
      yayCount: draft._count?.yays ?? 0,
      nayCount: draft._count?.nays ?? 0,
      commentCount: draft._count?.comments ?? 0,
      shareCount: draft._count?.shares ?? 0,
      hasYayed,
      hasNayed,
      hasBookmarked,
      createdAt: draft.createdAt,
      updatedAt: draft.updatedAt,
    };
  }
}

export const draftService = new DraftService();
