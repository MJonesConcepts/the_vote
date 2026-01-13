import prisma from "../config/database.js";
import { FeedItem } from "../types/index.js";
import { sanitizeUser, parsePagination, createPaginationMeta } from "../utils/helpers.js";

type FeedType = "post" | "primer" | "proposition";

export class FeedService {
  // --------------------------------------------
  // Home feed
  // --------------------------------------------
  async getHomeFeed(userId: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } =
      parsePagination(page, limit);

    const following = await prisma.follow.findMany({
      where: { followerId: userId },
      select: { followingId: true },
    });

    const followingIds = following.map((f) => f.followingId);
    const authorIds = [...followingIds, userId];

    const [posts, primers, propositions] = await Promise.all([
      prisma.post.findMany({
        where: {
          authorId: { in: authorIds },
          OR: [
            { visibility: "PUBLIC" as any },
            {
              visibility: "FOLLOWERS_ONLY" as any,
              authorId: { in: followingIds },
            },
            { authorId: userId },
          ],
        },
        include: {
          author: true,
          _count: {
            select: { yays: true, nays: true, comments: true, shares: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
      prisma.primer.findMany({
        where: {
          authorId: { in: authorIds },
          status: "ACTIVE" as any,
          isArchived: false,
          OR: [
            { visibility: "PUBLIC" as any },
            {
              visibility: "FOLLOWERS_ONLY" as any,
              authorId: { in: followingIds },
            },
            { authorId: userId },
          ],
        },
        include: {
          author: true,
          _count: {
            select: { yays: true, nays: true, comments: true, shares: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
      prisma.proposition.findMany({
        where: {
          authorId: { in: authorIds },
          status: "VOTING" as any,
          OR: [
            { visibility: "PUBLIC" as any },
            {
              visibility: "FOLLOWERS_ONLY" as any,
              authorId: { in: followingIds },
            },
            { authorId: userId },
          ],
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
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
    ]);

    const combined = [
      ...posts.map((p) => ({ ...p, _type: "post" as const })),
      ...primers.map((p) => ({ ...p, _type: "primer" as const })),
      ...propositions.map((p) => ({ ...p, _type: "proposition" as const })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const paginated = combined.slice(skip, skip + take);

    const feedItems = await Promise.all(
      paginated.map((item) => this.formatFeedItem(item, userId))
    );

    return {
      data: feedItems,
      pagination: createPaginationMeta(
        combined.length,
        currentPage,
        currentLimit
      ),
    };
  }

  // --------------------------------------------
  // Explore feed
  // --------------------------------------------
  async getExploreFeed(userId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } =
      parsePagination(page, limit);

    const [postsTotal, primersTotal, propositionsTotal] = await Promise.all([
      prisma.post.count({ where: { visibility: "PUBLIC" as any } }),
      prisma.primer.count({
        where: {
          visibility: "PUBLIC" as any,
          status: "ACTIVE" as any,
          isArchived: false,
        },
      }),
      prisma.proposition.count({
        where: { visibility: "PUBLIC" as any } as any,
      }),
    ]);

    const total = postsTotal + primersTotal + propositionsTotal;
    const fetchTake = skip + take;

    const [posts, primers, propositions] = await Promise.all([
      prisma.post.findMany({
        where: { visibility: "PUBLIC" as any },
        include: {
          author: true,
          _count: {
            select: { yays: true, nays: true, comments: true, shares: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: fetchTake,
      }),
      prisma.primer.findMany({
        where: {
          visibility: "PUBLIC" as any,
          status: "ACTIVE" as any,
          isArchived: false,
        },
        include: {
          author: true,
          _count: {
            select: { yays: true, nays: true, comments: true, shares: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: fetchTake,
      }),
      prisma.proposition.findMany({
        where: { visibility: "PUBLIC" as any } as any,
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
        orderBy: { createdAt: "desc" },
        take: fetchTake,
      }),
    ]);

    const combined = [
      ...posts.map((p) => ({ ...p, _type: "post" as const })),
      ...primers.map((p) => ({ ...p, _type: "primer" as const })),
      ...propositions.map((p) => ({ ...p, _type: "proposition" as const })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const pageSlice = combined.slice(skip, skip + take);

    const feedItems = await Promise.all(
      pageSlice.map((item) => this.formatFeedItem(item, userId))
    );

    return {
      data: feedItems,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // --------------------------------------------
  // Hashtag feed (NULL SAFE)
  // --------------------------------------------
  async getHashtagFeed(tag: string, userId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } =
      parsePagination(page, limit);

    const found = await prisma.hashtag.findFirst({
      where: { tag: tag.toLowerCase() },
      select: { id: true },
    });

    if (!found) {
      return {
        data: [],
        pagination: createPaginationMeta(0, currentPage, currentLimit),
      };
    }

    const [posts, primers, propositions] = await Promise.all([
      prisma.post.findMany({
        where: {
          visibility: "PUBLIC" as any,
          postHashtags: { some: { hashtagId: found.id } } as any,
        },
        include: {
          author: true,
          _count: {
            select: { yays: true, nays: true, comments: true, shares: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
      prisma.primer.findMany({
        where: {
          visibility: "PUBLIC" as any,
          status: "ACTIVE" as any,
          isArchived: false,
          primerHashtags: { some: { hashtagId: found.id } } as any,
        },
        include: {
          author: true,
          _count: {
            select: { yays: true, nays: true, comments: true, shares: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
      prisma.proposition.findMany({
        where: {
          visibility: "PUBLIC" as any,
          status: "VOTING" as any,
          tags: { some: { hashtagId: found.id } } as any,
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
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
    ]);

    const combined = [
      ...posts.map((p) => ({ ...p, _type: "post" as const })),
      ...primers.map((p) => ({ ...p, _type: "primer" as const })),
      ...propositions.map((p) => ({ ...p, _type: "proposition" as const })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const paginated = combined.slice(skip, skip + take);

    const feedItems = await Promise.all(
      paginated.map((item) => this.formatFeedItem(item, userId))
    );

    return {
      data: feedItems,
      pagination: createPaginationMeta(
        combined.length,
        currentPage,
        currentLimit
      ),
    };
  }

  // --------------------------------------------
  // Feed item formatter (LOWERCASE TYPE FIX)
  // --------------------------------------------
  private async formatFeedItem(item: any, userId?: string): Promise<FeedItem> {
    const type = item._type as FeedType;

    const author = item.isAnonymous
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
          createdAt: item.createdAt,
        }
      : sanitizeUser(item.author);

    return {
      type, // ✅ lowercase
      data: {
        id: item.id,
        author,
        content: item.content,
        title: item.title,
        mediaUrls: item.mediaUrls,
        mediaTypes: item.mediaTypes,
        visibility: item.visibility,
        isAnonymous: item.isAnonymous,
        yayCount: item?._count?.yays ?? 0,
        nayCount: item?._count?.nays ?? 0,
        commentCount: item?._count?.comments ?? 0,
        shareCount: item?._count?.shares ?? 0,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      },
      createdAt: item.createdAt,
    } as any;
  }
}

export const feedService = new FeedService();
