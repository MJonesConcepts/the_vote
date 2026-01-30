import prisma from "../config/database.js";
import { SearchResults, FeedItem } from "../types/index.js";
import { sanitizeUser, parsePagination, createPaginationMeta, sanitizeUserWithContext } from "../utils/helpers.js";

export class SearchService {
  // Global search
  async search(
    query: string,
    type: "all" | "users" | "posts" | "primers" | "drafts" | "propositions" | "hashtags" = "all",
    userId?: string,
    page?: number,
    limit?: number
  ): Promise<SearchResults> {
    const { skip, take } = parsePagination(page, limit);
    const results: SearchResults = {};

    // -----------------------------
    // USERS
    // -----------------------------
    if (type === "all" || type === "users") {
      const users = await prisma.user.findMany({
        where: {
          OR: [
            { username: { contains: query, mode: "insensitive" } },
            { displayName: { contains: query, mode: "insensitive" } },
          ],
          ...(userId && {
            NOT: {
              OR: [
                { blocking: { some: { blockedId: userId } } },
                { blockedBy: { some: { blockerId: userId } } },
              ],
            },
          }),
        },
        skip: type === "users" ? skip : 0,
        take: type === "users" ? take : 5,
      });

      results.users = users.map(sanitizeUser);
    }

    // -----------------------------
    // POSTS
    // -----------------------------
    if (type === "all" || type === "posts") {
      const posts = await prisma.post.findMany({
        where: {
          content: { contains: query, mode: "insensitive" },
          visibility: "PUBLIC",
          isArchived: false,
        },
        include: {
          author: true,
          _count: {
            select: { yays: true, nays: true, comments: true, shares: true },
          },
        },
        skip: type === "posts" ? skip : 0,
        take: type === "posts" ? take : 5,
        orderBy: { createdAt: "desc" },
      });

      results.posts = await Promise.all(posts.map((p) => this.formatPost(p, userId)));
    }

    // -----------------------------
    // PRIMERS
    // -----------------------------
    if (type === "all" || type === "primers") {
      const primers = await prisma.primer.findMany({
        where: {
          OR: [
            { title: { contains: query, mode: "insensitive" } },
            { content: { contains: query, mode: "insensitive" } },
          ],
          visibility: "PUBLIC",
          status: "ACTIVE",
          isArchived: false,
        },
        include: {
          author: true,
          _count: {
            select: { yays: true, nays: true, comments: true, shares: true },
          },
        },
        skip: type === "primers" ? skip : 0,
        take: type === "primers" ? take : 5,
        orderBy: { createdAt: "desc" },
      });

      results.primers = await Promise.all(primers.map((p) => this.formatPrimer(p, userId)));
    }

    // -----------------------------
    // DRAFTS
    // -----------------------------
    if (type === "all" || type === "drafts") {
      const drafts = await prisma.draft.findMany({
        where: {
          OR: [
            { title: { contains: query, mode: "insensitive" } },
            { content: { contains: query, mode: "insensitive" } },
          ],
          visibility: "PUBLIC",
          status: "ACTIVE",
          isArchived: false,
        },
        include: {
          author: true,
          _count: {
            select: { yays: true, nays: true, comments: true, shares: true },
          },
        },
        skip: type === "drafts" ? skip : 0,
        take: type === "drafts" ? take : 5,
        orderBy: { createdAt: "desc" },
      });

      results.drafts = await Promise.all(drafts.map((d) => this.formatDraft(d, userId)));
    }

    // -----------------------------
    // PROPOSITIONS
    // -----------------------------
    if (type === "all" || type === "propositions") {
      const propositions = await prisma.proposition.findMany({
        where: {
          OR: [
            { title: { contains: query, mode: "insensitive" } },
            { content: { contains: query, mode: "insensitive" } },
          ],
          visibility: "PUBLIC",
        },
        include: {
          author: true,
          options: { orderBy: { order: "asc" } },
          _count: {
            select: { votes: true, yays: true, nays: true, comments: true, shares: true },
          },
        },
        skip: type === "propositions" ? skip : 0,
        take: type === "propositions" ? take : 5,
        orderBy: { createdAt: "desc" },
      });

      results.propositions = await Promise.all(
        propositions.map((p) => this.formatProposition(p, userId))
      );
    }

    // -----------------------------
    // HASHTAGS
    // -----------------------------
    if (type === "all" || type === "hashtags") {
      const hashtags = await prisma.hashtag.findMany({
        where: {
          tag: { contains: query.replace("#", ""), mode: "insensitive" },
        },
        skip: type === "hashtags" ? skip : 0,
        take: type === "hashtags" ? take : 10,
        orderBy: { usageCount: "desc" },
      });

      results.hashtags = hashtags.map((h) => ({
        id: h.id,
        tag: h.tag,
        usageCount: h.usageCount,
        trendingScore: h.usageCount,
      }));
    }

    return results;
  }

  // Search users
  async searchUsers(query: string, userId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where: {
          OR: [
            { username: { contains: query, mode: "insensitive" } },
            { displayName: { contains: query, mode: "insensitive" } },
            { bio: { contains: query, mode: "insensitive" } },
          ],
          ...(userId && {
            NOT: {
              OR: [
                { blocking: { some: { blockedId: userId } } },
                { blockedBy: { some: { blockerId: userId } } },
              ],
            },
          }),
        },
        skip,
        take,
        // ✅ safe default ordering for Mongo
        orderBy: { createdAt: "desc" },
      }),
      prisma.user.count({
        where: {
          OR: [
            { username: { contains: query, mode: "insensitive" } },
            { displayName: { contains: query, mode: "insensitive" } },
          ],
        },
      }),
    ]);

    return {
      data: users.map(sanitizeUser),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // Get autocomplete suggestions
  async getAutocompleteSuggestions(query: string, userId?: string) {
    const [users, hashtags] = await Promise.all([
      prisma.user.findMany({
        where: {
          OR: [
            { username: { startsWith: query, mode: "insensitive" } },
            { displayName: { startsWith: query, mode: "insensitive" } },
          ],
          ...(userId && {
            NOT: {
              OR: [
                { blocking: { some: { blockedId: userId } } },
                { blockedBy: { some: { blockerId: userId } } },
              ],
            },
          }),
        },
        select: {
          id: true,
          username: true,
          displayName: true,
          avatar: true,
        },
        take: 5,
      }),
      prisma.hashtag.findMany({
        where: {
          tag: { startsWith: query.replace("#", ""), mode: "insensitive" },
        },
        select: {
          id: true,
          tag: true,
          usageCount: true,
        },
        take: 5,
        orderBy: { usageCount: "desc" },
      }),
    ]);

    return {
      users: users.map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        avatar: u.avatar,
      })),
      hashtags: hashtags.map((h) => ({
        id: h.id,
        tag: h.tag,
        usageCount: h.usageCount,
      })),
    };
  }

  // -----------------------------
  // Format helpers
  // -----------------------------
  private async formatPost(post: any, userId?: string): Promise<FeedItem> {
    let hasYayed = false;
    let hasNayed = false;

    if (userId) {
      const [yay, nay] = await Promise.all([
        prisma.yay.findFirst({ where: { userId, postId: post.id } }),
        prisma.nay.findFirst({ where: { userId, postId: post.id } }),
      ]);

      hasYayed = !!yay;
      hasNayed = !!nay;
    }

    return {
      type: "post",
      id: post.id,
      author: post.isAnonymous
        ? {
            id: "anonymous",
            email: "",
            username: "anonymous",
            displayName: "Anonymous",
            avatar: null,
            coverImage: null,
            bio: null,
            location: null,
            website: null,
            isVerified: false,
            isPrivate: false,
            createdAt: post.createdAt,
          }
        : sanitizeUserWithContext(post.author, post.postType === "SPONSORED" ? "sponsored" : "standard"),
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
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
    };
  }

  private async formatPrimer(primer: any, userId?: string): Promise<FeedItem> {
    let hasYayed = false;
    let hasNayed = false;

    if (userId) {
      const [yay, nay] = await Promise.all([
        prisma.yay.findFirst({ where: { userId, primerId: primer.id } }),
        prisma.nay.findFirst({ where: { userId, primerId: primer.id } }),
      ]);

      hasYayed = !!yay;
      hasNayed = !!nay;
    }

    return {
      type: "primer",
      id: primer.id,
      author: primer.isAnonymous
        ? {
            id: "anonymous",
            email: "",
            username: "anonymous",
            displayName: "Anonymous",
            avatar: null,
            coverImage: null,
            bio: null,
            location: null,
            website: null,
            isVerified: false,
            isPrivate: false,
            createdAt: primer.createdAt,
          }
        : sanitizeUserWithContext(primer.author, "standard"),
      title: primer.title,
      content: primer.content,
      mediaUrls: primer.mediaUrls,
      mediaTypes: primer.mediaTypes,
      visibility: primer.visibility,
      isAnonymous: primer.isAnonymous,
      viewCount: primer.viewCount,
      yayCount: primer._count?.yays ?? 0,
      nayCount: primer._count?.nays ?? 0,
      commentCount: primer._count?.comments ?? 0,
      shareCount: primer._count?.shares ?? 0,
      hasYayed,
      hasNayed,
      createdAt: primer.createdAt,
      updatedAt: primer.updatedAt,
    };
  }

  private async formatDraft(draft: any, userId?: string): Promise<FeedItem> {
    let hasYayed = false;
    let hasNayed = false;

    if (userId) {
      const [yay, nay] = await Promise.all([
        prisma.yay.findFirst({ where: { userId, draftId: draft.id } }),
        prisma.nay.findFirst({ where: { userId, draftId: draft.id } }),
      ]);

      hasYayed = !!yay;
      hasNayed = !!nay;
    }

    return {
      type: "draft",
      id: draft.id,
      author: draft.isAnonymous
        ? {
            id: "anonymous",
            email: "",
            username: "anonymous",
            displayName: "Anonymous",
            avatar: null,
            coverImage: null,
            bio: null,
            location: null,
            website: null,
            isVerified: false,
            isPrivate: false,
            createdAt: draft.createdAt,
          }
        : sanitizeUserWithContext(draft.author, "standard"),
      title: draft.title,
      content: draft.content,
      mediaUrls: draft.mediaUrls,
      mediaTypes: draft.mediaTypes,
      visibility: draft.visibility,
      isAnonymous: draft.isAnonymous,
      viewCount: draft.viewCount,
      yayCount: draft._count?.yays ?? 0,
      nayCount: draft._count?.nays ?? 0,
      commentCount: draft._count?.comments ?? 0,
      shareCount: draft._count?.shares ?? 0,
      hasYayed,
      hasNayed,
      createdAt: draft.createdAt,
      updatedAt: draft.updatedAt,
    };
  }

  private async formatProposition(proposition: any, userId?: string): Promise<FeedItem> {
    let hasYayed = false;
    let hasNayed = false;
    let hasVoted = false;
    let userVoteOptionId: string | undefined;

    if (userId) {
      const [yay, nay, vote] = await Promise.all([
        prisma.yay.findFirst({ where: { userId, propositionId: proposition.id } }),
        prisma.nay.findFirst({ where: { userId, propositionId: proposition.id } }),
        prisma.vote.findFirst({ where: { userId, propositionId: proposition.id } }),
      ]);

      hasYayed = !!yay;
      hasNayed = !!nay;
      hasVoted = !!vote;
      userVoteOptionId = vote?.optionId;
    }

    return {
      type: "proposition",
      id: proposition.id,
      author: proposition.isAnonymous
        ? {
            id: "anonymous",
            email: "",
            username: "anonymous",
            displayName: "Anonymous",
            avatar: null,
            coverImage: null,
            bio: null,
            location: null,
            website: null,
            isVerified: false,
            isPrivate: false,
            createdAt: proposition.createdAt,
          }
        : sanitizeUserWithContext(proposition.author, "standard"),
      title: proposition.title,
      content: proposition.content,
      mediaUrls: proposition.mediaUrls,
      mediaTypes: proposition.mediaTypes,
      visibility: proposition.visibility,
      isAnonymous: proposition.isAnonymous,
      viewCount: proposition.viewCount,
      yayCount: proposition._count?.yays ?? 0,
      nayCount: proposition._count?.nays ?? 0,
      commentCount: proposition._count?.comments ?? 0,
      shareCount: proposition._count?.shares ?? 0,
      hasYayed,
      hasNayed,
      options: (proposition.options || []).map((o: any) => ({
        id: o.id,
        text: o.text,
        voteCount: o.voteCount,
        percentage: o.percentage,
      })),
      status: proposition.status,
      votingEndsAt: proposition.votingEndsAt,
      totalVotes: proposition._count?.votes ?? 0,
      hasVoted,
      userVoteOptionId,
      createdAt: proposition.createdAt,
      updatedAt: proposition.updatedAt,
    };
  }
}

export const searchService = new SearchService();
