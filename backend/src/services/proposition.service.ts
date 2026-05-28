import prisma from "../config/database.js";
import config from "../config/index.js";
import { CreatePropositionRequest, FeedItem, VoteOptionResponse } from "../types/index.js";
import { blockchain } from "./blockchain.service.js";
import {
  sanitizeUser,
  AppError,
  parsePagination,
  createPaginationMeta,
  calculatePercentage,
  extractHashtags,
  extractMentions,
  sanitizeUserWithContext,
  makeAnonymousUser,
} from "../utils/helpers.js";
import { socketService } from "./socket.service.js";

export class PropositionService {
  private async assertCommunityMember(communityId: string | null | undefined, userId: string) {
    if (!communityId) return;
    const membership = await prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    if (!membership || membership.status !== "APPROVED") throw new AppError("Not an approved community member", 403);
  }

  /**
   * Generate unique proposition code in format AP#0000001
   */
  private async generatePropositionCode(): Promise<string> {
    const counter = await prisma.propositionCounter.upsert({
      where: { id: "proposition-counter" },
      update: { lastNumber: { increment: 1 } },
      create: { id: "proposition-counter", lastNumber: 1 },
    });

    const number = counter.lastNumber.toString().padStart(7, "0");
    return `AP#${number}`;
  }

  // Create proposition directly (not from primer)
  async create(userId: string, data: CreatePropositionRequest): Promise<FeedItem> {
    const hashtags = extractHashtags(data.content);
    const mentions = extractMentions(data.content);
    const options = Array.isArray(data.options) ? data.options : [];

    const votingPeriodDays = data.votingPeriodDays || config.voting.propositionVotingPeriodDays;
    const votingEndsAt = new Date();
    votingEndsAt.setDate(votingEndsAt.getDate() + votingPeriodDays);

    const propositionCode = await this.generatePropositionCode();

    const proposition = await prisma.$transaction(async (tx) => {
      const primer = await tx.primer.create({
        data: {
          authorId: userId,
          title: data.title,
          content: data.content,
          mediaUrls: data.mediaUrls || [],
          mediaTypes: data.mediaTypes || [],
          category: data.category as any,
          tags: data.tags || [],
          options,
          visibility: (data.visibility as any) || "PUBLIC",
          isAnonymous: data.isAnonymous || false,
          allowTextResponse: data.allowTextResponse || false,
          status: "ARCHIVED",
          isArchived: true,
          archivedAt: new Date(),
        },
      });

      return tx.proposition.create({
        data: {
          propositionCode,
          author: { connect: { id: userId } },
          primer: { connect: { id: primer.id } },
          title: data.title,
          content: data.content,
          mediaUrls: data.mediaUrls || [],
          mediaTypes: data.mediaTypes || [],
          category: data.category as any,
          tags: data.tags || [],
          visibility: (data.visibility as any) || "PUBLIC",
          isAnonymous: data.isAnonymous || false,
          allowTextResponse: data.allowTextResponse || false,
          votingEndsAt,
          status: "VOTING",

          // Mongo-safe array field
          hashtagIds: [],

          options: {
            create: options.map((text, index) => ({ text, order: index })),
          },
        },
        include: {
          author: true,
          options: { orderBy: { order: "asc" } },
          _count: {
            select: {
              votes: true,
              yays: true,
              nays: true,
              comments: true,
              shares: true,
            },
          },
        },
      });
    });
    // --------------------------------
    // HASHTAGS (Mongo-safe: store ids array + usageCount)
    // --------------------------------
    if (hashtags.length > 0) {
      for (const tag of hashtags) {
        const hashtag = await prisma.hashtag.upsert({
          where: { tag },
          update: { usageCount: { increment: 1 } },
          create: { tag, usageCount: 1 },
        });

        await prisma.proposition.update({
          where: { id: proposition.id },
          data: { hashtagIds: { push: hashtag.id } },
        });
      }
    }

    // --------------------------------
    // MENTIONS
    // --------------------------------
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
            propositionId: proposition.id,
          },
        });

        await prisma.notification.create({
          data: {
            receiverId: mentionedUser.id,
            senderId: userId,
            type: "MENTION",
            title: "New Mention",
            body: "You were mentioned in a proposition",
            data: { propositionId: proposition.id },
          },
        });
      }
    }

    blockchain.propositionCreated(proposition.id, userId, data.title || proposition.id);
    return this.formatProposition(proposition, userId);
  }

  // Get proposition by ID
  async getById(propositionId: string, currentUserId?: string): Promise<FeedItem> {
    const proposition = await prisma.proposition.findUnique({
      where: { id: propositionId },
      include: {
        author: true,
        options: { orderBy: { order: "asc" } },
        _count: {
          select: {
            votes: true,
            yays: true,
            nays: true,
            comments: true,
            shares: true,
          },
        },
      },
    });

    if (!proposition) throw new AppError("Proposition not found", 404);
    await this.assertCommunityMember(proposition.communityId, currentUserId || "");

    await prisma.proposition.update({
      where: { id: propositionId },
      data: { viewCount: { increment: 1 } },
    });

    // ✅ return shape consistent with feeds:
    return this.formatProposition({ ...proposition, viewCount: proposition.viewCount + 1 }, currentUserId);
  }

  // Get propositions feed
  async getFeed(
    currentUserId?: string,
    page?: number,
    limit?: number,
    category?: string,
    status?: string
  ) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    // ✅ IMPORTANT: guard against "undefined"/"" coming from query parsing
    const cleanCategory =
      typeof category === "string" && category !== "" && category !== "undefined"
        ? category
        : undefined;

    const cleanStatus =
      typeof status === "string" && status !== "" && status !== "undefined"
        ? status
        : undefined;

    // ✅ Only include category when it's valid; never pass "undefined" to Prisma enum
    const whereClause: any = {
      visibility: "PUBLIC",
      communityId: null,
      ...(cleanCategory ? { category: cleanCategory } : {}),
      status: cleanStatus || "VOTING",
    };

    const [propositions, total] = await Promise.all([
      prisma.proposition.findMany({
        where: whereClause,
        include: {
          author: true,
          options: { orderBy: { order: "asc" } },
          _count: {
            select: {
              votes: true,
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
      // ✅ count() returns number; no select allowed
      prisma.proposition.count({ where: whereClause }),
    ]);

    return {
      data: await Promise.all(propositions.map((p) => this.formatProposition(p, currentUserId))),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async getActive(currentUserId?: string, page?: number, limit?: number) {
    return this.getFeed(currentUserId, page, limit, undefined, "VOTING");
  }

  async getResults(currentUserId?: string, page?: number, limit?: number) {
    // ✅ match closeVoting() which sets status to "CLOSED"
    return this.getFeed(currentUserId, page, limit, undefined, "CLOSED");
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
      communityId: null,
      ...(isOwner ? {} : { visibility: "PUBLIC" }),
    };

    const [propositions, total] = await Promise.all([
      prisma.proposition.findMany({
        where: whereClause,
        include: {
          author: true,
          options: { orderBy: { order: "asc" } },
          _count: {
            select: {
              votes: true,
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
      prisma.proposition.count({ where: whereClause }),
    ]);

    return {
      data: await Promise.all(propositions.map((p) => this.formatProposition(p, currentUserId))),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  /**
   * Vote on a proposition
   * ✅ Mongo-safe: uses findFirst for safety, and updates counts in a tx.
   */
  async vote(
    propositionId: string,
    userId: string,
    optionId: string,
    isAnonymous: boolean = false,
    textResponse?: string
  ): Promise<VoteOptionResponse[]> {
    const result = await prisma.$transaction(async (tx) => {
      const proposition = await tx.proposition.findUnique({
        where: { id: propositionId },
        include: { options: true },
      });

      if (!proposition) throw new AppError("Proposition not found", 404);
      await this.assertCommunityMember(proposition.communityId, userId);
      if (proposition.status !== "VOTING") throw new AppError("Voting has ended for this proposition", 400);
      if (proposition.votingEndsAt && new Date() > proposition.votingEndsAt) throw new AppError("Voting period has ended", 400);

      const option = proposition.options.find((o) => o.id === optionId);
      if (!option) throw new AppError("Invalid option", 400);

      const existingVote = await tx.vote.findFirst({
        where: { userId, propositionId },
      });

      if (existingVote) throw new AppError("Already voted on this proposition", 400);

      const trimmedResponse = typeof textResponse === "string" ? textResponse.trim() : "";
      if (trimmedResponse && !proposition.allowTextResponse) {
        throw new AppError("Text responses are not enabled for this proposition", 400);
      }

      await tx.vote.create({
        data: {
          userId,
          propositionId,
          optionId,
          isAnonymous,
          textResponse: trimmedResponse || undefined,
        },
      });

      // Recompute vote counts + percentages
      await this.updateVoteCountsTx(tx, propositionId);

      const updatedOptions = await tx.voteOption.findMany({
        where: { propositionId },
        orderBy: { order: "asc" },
      });

      return updatedOptions.map((o) => ({
        id: o.id,
        text: o.text,
        voteCount: o.voteCount,
        percentage: o.percentage,
      })) as VoteOptionResponse[];
    });

    // Emit outside tx
    try {
      socketService.emitVote(propositionId, optionId, result);
    } catch (error) {
      console.error("Socket emit error:", error);
    }

    const selectedOption = result.find((o) => o.id === optionId);
    blockchain.vote(userId, propositionId, optionId, selectedOption?.text);
    return result;
  }

  // TX-safe update vote counts and percentages
  private async updateVoteCountsTx(tx: any, propositionId: string): Promise<void> {
    const options = await tx.voteOption.findMany({
      where: { propositionId },
      include: { _count: { select: { votes: true } } },
    });

    const totalVotes = options.reduce((sum: number, o: any) => sum + (o._count?.votes ?? 0), 0);

    for (const option of options) {
      const votes = option._count?.votes ?? 0;
      await tx.voteOption.update({
        where: { id: option.id },
        data: {
          voteCount: votes,
          percentage: calculatePercentage(votes, totalVotes),
        },
      });
    }
  }

  // Close voting and calculate results
  async closeVoting(propositionId: string): Promise<void> {
    const proposition = await prisma.proposition.findUnique({
      where: { id: propositionId },
      include: {
        options: { orderBy: { voteCount: "desc" } },
        _count: { select: { votes: true } },
      },
    });

    if (!proposition) throw new AppError("Proposition not found", 404);
    if (proposition.status !== "VOTING") return;

    const totalVotes = proposition._count?.votes ?? 0;
    const winningOption = proposition.options?.[0];

    await prisma.propositionResult.create({
      data: {
        propositionId,
        totalVotes,
        winningOption: winningOption?.text,
        resultsJson: {
          options: proposition.options.map((o: any) => ({
            id: o.id,
            text: o.text,
            votes: o.voteCount,
            percentage: o.percentage,
          })),
        },
      },
    });

    await prisma.proposition.update({
      where: { id: propositionId },
      data: { status: "CLOSED" },
    });

    await prisma.notification.create({
      data: {
        receiverId: proposition.authorId,
        type: "PROPOSITION_RESULT",
        title: "Voting Complete",
        body: `Results are in for "${proposition.title}"`,
        data: { propositionId },
      },
    });

    const voters = await prisma.vote.findMany({
      where: { propositionId },
      select: { userId: true },
    });

    for (const voter of voters) {
      if (voter.userId !== proposition.authorId) {
        await prisma.notification.create({
          data: {
            receiverId: voter.userId,
            type: "PROPOSITION_RESULT",
            title: "Voting Complete",
            body: `Results are in for a proposition you voted on`,
            data: { propositionId },
          },
        });
      }
    }
  }

  // Yay proposition (Mongo-safe toggle pattern)
  async yay(propositionId: string, userId: string): Promise<{ yayed: boolean; yayCount: number }> {
    const propositionForAccess = await prisma.proposition.findUnique({ where: { id: propositionId }, select: { communityId: true } });
    if (!propositionForAccess) throw new AppError("Proposition not found", 404);
    await this.assertCommunityMember(propositionForAccess.communityId, userId);

    // remove any nay
    await prisma.nay.deleteMany({ where: { userId, propositionId } });

    // toggle yay
    const existingYay = await prisma.yay.findFirst({ where: { userId, propositionId } });
    if (existingYay) {
      await prisma.yay.delete({ where: { id: existingYay.id } });
      const yayCount = await prisma.yay.count({ where: { propositionId } });
      return { yayed: false, yayCount };
    }

    await prisma.yay.create({ data: { userId, propositionId } });
    blockchain.yay(userId, propositionId, 'proposition');

    const proposition = await prisma.proposition.findUnique({
      where: { id: propositionId },
      select: { authorId: true },
    });

    if (proposition && proposition.authorId !== userId) {
      await prisma.notification.create({
        data: {
          receiverId: proposition.authorId,
          senderId: userId,
          type: "YAY",
          title: "New Yay",
          body: "Someone yayed your proposition",
          data: { propositionId },
        },
      });
    }

    const yayCount = await prisma.yay.count({ where: { propositionId } });
    return { yayed: true, yayCount };
  }

  async removeYay(propositionId: string, userId: string): Promise<{ yayCount: number }> {
    const proposition = await prisma.proposition.findUnique({ where: { id: propositionId }, select: { communityId: true } });
    await this.assertCommunityMember(proposition?.communityId, userId);
    await prisma.yay.deleteMany({ where: { userId, propositionId } });
    const yayCount = await prisma.yay.count({ where: { propositionId } });
    return { yayCount };
  }

  // Nay proposition (Mongo-safe)
  async nay(propositionId: string, userId: string): Promise<{ nayed: boolean; nayCount: number }> {
    const propositionForAccess = await prisma.proposition.findUnique({ where: { id: propositionId }, select: { communityId: true } });
    if (!propositionForAccess) throw new AppError("Proposition not found", 404);
    await this.assertCommunityMember(propositionForAccess.communityId, userId);

    // remove yay
    await prisma.yay.deleteMany({ where: { userId, propositionId } });

    const existingNay = await prisma.nay.findFirst({ where: { userId, propositionId } });
    if (existingNay) {
      await prisma.nay.delete({ where: { id: existingNay.id } });
      const nayCount = await prisma.nay.count({ where: { propositionId } });
      return { nayed: false, nayCount };
    }

    await prisma.nay.create({ data: { userId, propositionId } });
    blockchain.nay(userId, propositionId, 'proposition');

    const nayCount = await prisma.nay.count({ where: { propositionId } });
    return { nayed: true, nayCount };
  }

  async removeNay(propositionId: string, userId: string): Promise<{ nayCount: number }> {
    const proposition = await prisma.proposition.findUnique({ where: { id: propositionId }, select: { communityId: true } });
    await this.assertCommunityMember(proposition?.communityId, userId);
    await prisma.nay.deleteMany({ where: { userId, propositionId } });
    const nayCount = await prisma.nay.count({ where: { propositionId } });
    return { nayCount };
  }

  // Helper to format proposition response
  private async formatProposition(proposition: any, currentUserId?: string): Promise<FeedItem> {
    let hasYayed = false;
    let hasNayed = false;
    let hasBookmarked = false;
    let hasVoted = false;
    let userVoteOptionId: string | undefined;

    if (currentUserId) {
      const [yay, nay, bookmark, vote] = await Promise.all([
        prisma.yay.findFirst({ where: { userId: currentUserId, propositionId: proposition.id } }),
        prisma.nay.findFirst({ where: { userId: currentUserId, propositionId: proposition.id } }),
        prisma.bookmark.findFirst({ where: { userId: currentUserId, propositionId: proposition.id } }),
        prisma.vote.findFirst({ where: { userId: currentUserId, propositionId: proposition.id } }),
      ]);

      hasYayed = !!yay;
      hasNayed = !!nay;
      hasBookmarked = !!bookmark;
      hasVoted = !!vote;
      userVoteOptionId = vote?.optionId;
    }

    const options: VoteOptionResponse[] = (proposition.options || []).map((o: any) => ({
      id: o.id,
      text: o.text,
      voteCount: o.voteCount,
      percentage: o.percentage,
    }));

      return {
        type: "proposition",
        id: proposition.id,
        propositionCode: proposition.propositionCode,
        author: proposition.isAnonymous
          ? makeAnonymousUser({ createdAt: proposition.createdAt })
          : sanitizeUserWithContext(proposition.author, "standard"),
      title: proposition.title,
      content: proposition.content,
      mediaUrls: proposition.mediaUrls,
      mediaTypes: proposition.mediaTypes,
      visibility: proposition.visibility,
      isAnonymous: proposition.isAnonymous,
      allowTextResponse: proposition.allowTextResponse,
      viewCount: proposition.viewCount,

      yayCount: proposition._count?.yays ?? 0,
      nayCount: proposition._count?.nays ?? 0,
      commentCount: proposition._count?.comments ?? 0,
      shareCount: proposition._count?.shares ?? 0,

      hasYayed,
      hasNayed,
      hasBookmarked,
      options,
      status: proposition.status,
      votingEndsAt: proposition.votingEndsAt,
      totalVotes: proposition._count?.votes ?? 0,
      hasVoted,
      userVoteOptionId,

      // ✅ allow frontend to show "Voting has ended" consistently
      result: proposition.status === "CLOSED",

      createdAt: proposition.createdAt,
      updatedAt: proposition.updatedAt,
    };
  }
}

export const propositionService = new PropositionService();

