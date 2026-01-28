import prisma from "../config/database.js";
import { FeedItem } from "../types/index.js";
import { sanitizeUser, parsePagination, createPaginationMeta, sanitizeUserWithContext } from "../utils/helpers.js";

type FeedType = "post" | "primer" | "proposition" | "adpost";

/** -------------------------------------------------------
 * Helpers (recent > popular > random) for explore/infinite
 * ------------------------------------------------------ */

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function safeNum(v: any) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

// Deterministic RNG from seed (LCG)
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function scoreItem(item: any, nowMs: number, rand: () => number) {
  const createdAt = item?.createdAt ? new Date(item.createdAt).getTime() : 0;
  const ageHours = createdAt ? (nowMs - createdAt) / 36e5 : 1e9;

  const recencyScore = Math.exp(-ageHours / 72);

  const yay = safeNum(item?._count?.yays);
  const nay = safeNum(item?._count?.nays);
  const comments = safeNum(item?._count?.comments);
  const shares = safeNum(item?._count?.shares);
  const views = safeNum(item?.viewCount);

  const rawEng =
    yay * 2 +
    comments * 1.5 +
    shares * 2 +
    Math.sqrt(Math.max(0, views)) * 0.5 -
    nay * 0.5;

  const popularityScore = Math.log1p(Math.max(0, rawEng));
  const randomNoise = rand() * 0.15;

  const weight = recencyScore * 3.0 + popularityScore * 1.0 + randomNoise;
  return clamp(weight, 0.01, 999);
}

function weightedSample<T>(
  items: T[],
  k: number,
  weightFn: (x: T) => number,
  rand: () => number
): T[] {
  const pool = items.slice();
  const picked: T[] = [];
  const take = Math.min(k, pool.length);

  for (let n = 0; n < take; n++) {
    let total = 0;
    const weights = pool.map((x) => {
      const w = weightFn(x);
      total += w;
      return w;
    });

    let r = rand() * total;
    let idx = 0;
    for (; idx < pool.length; idx++) {
      r -= weights[idx];
      if (r <= 0) break;
    }

    const chosen = pool.splice(Math.min(idx, pool.length - 1), 1)[0];
    picked.push(chosen);
  }

  return picked;
}

function encodeCursor(obj: any) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64");
}
function decodeCursor(cursor?: string) {
  if (!cursor) return null;
  try {
    const json = Buffer.from(cursor, "base64").toString("utf8");
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export class FeedService {
  // --------------------------------------------
  // ✅ NEW: bulk interaction maps (correct for your schema)
  // --------------------------------------------
  private async getUserInteractionMaps(userId: string, items: any[]) {
    const postIds = items.filter((i) => i._type === "post").map((i) => i.id);
    const primerIds = items.filter((i) => i._type === "primer").map((i) => i.id);
    const propIds = items.filter((i) => i._type === "proposition").map((i) => i.id);

    const [
      postYays,
      postNays,
      postBookmarks,
      primerYays,
      primerNays,
      primerBookmarks,
      propYays,
      propNays,
      propBookmarks,
      votes,
    ] = await Promise.all([
      postIds.length
        ? prisma.yay.findMany({ where: { userId, postId: { in: postIds } }, select: { postId: true } })
        : Promise.resolve([]),
      postIds.length
        ? prisma.nay.findMany({ where: { userId, postId: { in: postIds } }, select: { postId: true } })
        : Promise.resolve([]),
      postIds.length
        ? prisma.bookmark.findMany({ where: { userId, postId: { in: postIds } }, select: { postId: true } })
        : Promise.resolve([]),

      primerIds.length
        ? prisma.yay.findMany({ where: { userId, primerId: { in: primerIds } }, select: { primerId: true } })
        : Promise.resolve([]),
      primerIds.length
        ? prisma.nay.findMany({ where: { userId, primerId: { in: primerIds } }, select: { primerId: true } })
        : Promise.resolve([]),
      primerIds.length
        ? prisma.bookmark.findMany({ where: { userId, primerId: { in: primerIds } }, select: { primerId: true } })
        : Promise.resolve([]),

      propIds.length
        ? prisma.yay.findMany({ where: { userId, propositionId: { in: propIds } }, select: { propositionId: true } })
        : Promise.resolve([]),
      propIds.length
        ? prisma.nay.findMany({ where: { userId, propositionId: { in: propIds } }, select: { propositionId: true } })
        : Promise.resolve([]),
      propIds.length
        ? prisma.bookmark.findMany({
            where: { userId, propositionId: { in: propIds } },
            select: { propositionId: true },
          })
        : Promise.resolve([]),

      propIds.length
        ? prisma.vote.findMany({
            where: { userId, propositionId: { in: propIds } },
            select: { propositionId: true, optionId: true },
          })
        : Promise.resolve([]),
    ]);

    return {
      post: {
        yayed: new Set(postYays.map((x: any) => String(x.postId))),
        nayed: new Set(postNays.map((x: any) => String(x.postId))),
        bookmarked: new Set(postBookmarks.map((x: any) => String(x.postId))),
      },
      primer: {
        yayed: new Set(primerYays.map((x: any) => String(x.primerId))),
        nayed: new Set(primerNays.map((x: any) => String(x.primerId))),
        bookmarked: new Set(primerBookmarks.map((x: any) => String(x.primerId))),
      },
      proposition: {
        yayed: new Set(propYays.map((x: any) => String(x.propositionId))),
        nayed: new Set(propNays.map((x: any) => String(x.propositionId))),
        bookmarked: new Set(propBookmarks.map((x: any) => String(x.propositionId))),
        voteByPropId: new Map(votes.map((v: any) => [String(v.propositionId), String(v.optionId)])),
      },
    };
  }

  // --------------------------------------------
  // Home feed
  // --------------------------------------------
  async getHomeFeed(userId: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const following = await prisma.follow.findMany({
      where: { followerId: userId },
      select: { followingId: true },
    });

    const followingIds = following.map((f) => f.followingId);
    const authorIds = [...followingIds, userId];

    const [posts, primers, propositions, adposts] = await Promise.all([
      prisma.post.findMany({
        where: {
          authorId: { in: authorIds },
          isArchived: false,
          OR: [
            { visibility: "PUBLIC" as any },
            { visibility: "FOLLOWERS_ONLY" as any, authorId: { in: followingIds } },
            { authorId: userId },
          ],
        },
        include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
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
            { visibility: "FOLLOWERS_ONLY" as any, authorId: { in: followingIds } },
            { authorId: userId },
          ],
        },
        include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
      prisma.proposition.findMany({
        where: {
          authorId: { in: authorIds },
          status: "VOTING" as any,
          OR: [
            { visibility: "PUBLIC" as any },
            { visibility: "FOLLOWERS_ONLY" as any, authorId: { in: followingIds } },
            { authorId: userId },
          ],
        },
        include: {
          author: true,
          options: { orderBy: { order: "asc" } },
          _count: { select: { votes: true, yays: true, nays: true, comments: true, shares: true } },
        },
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
      prisma.adPost.findMany({
        where: { status: "APPROVED", visibility: "PUBLIC" as any },
        include: { author: true },
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
    ]);

    const combined = [
      ...posts.map((p) => ({ ...p, _type: "post" as const })),
      ...primers.map((p) => ({ ...p, _type: "primer" as const })),
      ...propositions.map((p) => ({ ...p, _type: "proposition" as const })),
      ...adposts.map((p) => ({ ...p, _type: "adpost" as const })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const paginated = combined.slice(skip, skip + take);

    const maps = await this.getUserInteractionMaps(userId, paginated);

    const feedItems = await Promise.all(paginated.map((item) => this.formatFeedItem(item, userId, maps)));

    return {
      data: feedItems,
      pagination: createPaginationMeta(combined.length, currentPage, currentLimit),
    };
  }

  // Associates feed (posts + primers from accepted associates)
  async getAssociatesFeed(userId: string, limit: number = 3) {
    const take = Math.max(1, Math.min(limit, 20));

    const associates = await prisma.associate.findMany({
      where: {
        status: "ACCEPTED" as any,
        OR: [{ initiatorId: userId }, { receiverId: userId }],
      },
      select: { initiatorId: true, receiverId: true },
    });

    const associateIds = Array.from(
      new Set(
        associates
          .flatMap((a) => [a.initiatorId, a.receiverId])
          .filter((id) => id && id !== userId)
      )
    );

    if (associateIds.length === 0) {
      return { data: [], pagination: createPaginationMeta(0, 1, take) };
    }

    const [posts, primers] = await Promise.all([
      prisma.post.findMany({
        where: {
          authorId: { in: associateIds },
          isArchived: false,
          OR: [
            { visibility: "PUBLIC" as any },
            { visibility: "ASSOCIATES_ONLY" as any },
          ],
        },
        include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
      prisma.primer.findMany({
        where: {
          authorId: { in: associateIds },
          status: "ACTIVE" as any,
          isArchived: false,
          OR: [
            { visibility: "PUBLIC" as any },
            { visibility: "ASSOCIATES_ONLY" as any },
          ],
        },
        include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
    ]);

    const combined = [
      ...posts.map((p) => ({ ...p, _type: "post" as const })),
      ...primers.map((p) => ({ ...p, _type: "primer" as const })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const sliced = combined.slice(0, take);
    const maps = await this.getUserInteractionMaps(userId, sliced);
    const feedItems = await Promise.all(sliced.map((item) => this.formatFeedItem(item, userId, maps)));

    return {
      data: feedItems,
      pagination: createPaginationMeta(combined.length, 1, take),
    };
  }

  // --------------------------------------------
  // Explore feed (FINITE pagination)
  // --------------------------------------------
  async getExploreFeed(userId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [postsTotal, primersTotal, propositionsTotal, adpostsTotal] = await Promise.all([
      prisma.post.count({ where: { visibility: "PUBLIC" as any, isArchived: false } }),
      prisma.primer.count({ where: { visibility: "PUBLIC" as any, status: "ACTIVE" as any, isArchived: false } }),
      prisma.proposition.count({ where: { visibility: "PUBLIC" as any } as any }),
      prisma.adPost.count({ where: { visibility: "PUBLIC" as any, status: "APPROVED" as any } }),
    ]);

    const total = postsTotal + primersTotal + propositionsTotal + adpostsTotal;
    const fetchTake = skip + take;

    const [posts, primers, propositions, adposts] = await Promise.all([
      prisma.post.findMany({
        where: { visibility: "PUBLIC" as any, isArchived: false },
        include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
        orderBy: { createdAt: "desc" },
        take: fetchTake,
      }),
      prisma.primer.findMany({
        where: { visibility: "PUBLIC" as any, status: "ACTIVE" as any, isArchived: false },
        include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
        orderBy: { createdAt: "desc" },
        take: fetchTake,
      }),
      prisma.proposition.findMany({
        where: { visibility: "PUBLIC" as any } as any,
        include: {
          author: true,
          options: { orderBy: { order: "asc" } },
          _count: { select: { votes: true, yays: true, nays: true, comments: true, shares: true } },
        },
        orderBy: { createdAt: "desc" },
        take: fetchTake,
      }),
      prisma.adPost.findMany({
        where: { visibility: "PUBLIC" as any, status: "APPROVED" as any },
        include: { author: true },
        orderBy: { createdAt: "desc" },
        take: fetchTake,
      }),
    ]);

    const combined = [
      ...posts.map((p) => ({ ...p, _type: "post" as const })),
      ...primers.map((p) => ({ ...p, _type: "primer" as const })),
      ...propositions.map((p) => ({ ...p, _type: "proposition" as const })),
      ...adposts.map((p) => ({ ...p, _type: "adpost" as const })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const pageSlice = combined.slice(skip, skip + take);

    const maps = userId ? await this.getUserInteractionMaps(userId, pageSlice) : null;

    const feedItems = await Promise.all(pageSlice.map((item) => this.formatFeedItem(item, userId, maps)));

    return {
      data: feedItems,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // --------------------------------------------
  // ✅ NEW: Explore feed (INFINITE)
  // --------------------------------------------
  async getExploreInfinite(userId?: string, cursor?: string, limit: number = 10) {
    const nowMs = Date.now();

    const decoded = decodeCursor(cursor) as | { page?: number; seed?: number; cycle?: number } | null;

    const page = Math.max(0, Number(decoded?.page ?? 0));
    const seed = Number.isFinite(Number(decoded?.seed)) ? Number(decoded?.seed) : Math.floor(Math.random() * 1_000_000_000);

    const cycle = Math.max(0, Number(decoded?.cycle ?? 0));
    const rand = makeRng(seed + cycle * 99991);

    const WINDOW = 250;

    const [posts, primers, propositions, adposts] = await Promise.all([
      prisma.post.findMany({
        where: { visibility: "PUBLIC" as any, isArchived: false },
        include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
        orderBy: { createdAt: "desc" },
        take: WINDOW,
      }),
      prisma.primer.findMany({
        where: { visibility: "PUBLIC" as any, status: "ACTIVE" as any, isArchived: false },
        include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
        orderBy: { createdAt: "desc" },
        take: WINDOW,
      }),
      prisma.proposition.findMany({
        where: { visibility: "PUBLIC" as any } as any,
        include: {
          author: true,
          options: { orderBy: { order: "asc" } },
          _count: { select: { votes: true, yays: true, nays: true, comments: true, shares: true } },
        },
        orderBy: { createdAt: "desc" },
        take: WINDOW,
      }),
      prisma.adPost.findMany({
        where: { visibility: "PUBLIC" as any, status: "APPROVED" as any },
        include: { author: true },
        orderBy: { createdAt: "desc" },
        take: WINDOW,
      }),
    ]);

    const combined = [
      ...posts.map((p) => ({ ...p, _type: "post" as const })),
      ...primers.map((p) => ({ ...p, _type: "primer" as const })),
      ...propositions.map((p) => ({ ...p, _type: "proposition" as const })),
      ...adposts.map((p) => ({ ...p, _type: "adpost" as const })),
    ];

    if (combined.length === 0) {
      return { data: [], cursor: encodeCursor({ page: 0, seed, cycle }), hasMore: false };
    }

    const ordering = weightedSample(combined, combined.length, (x) => scoreItem(x as any, nowMs, rand), rand);

    const start = page * limit;
    const end = start + limit;

    let slice = ordering.slice(start, end);

    let nextPage = page + 1;
    let nextCycle = cycle;

    if (slice.length < limit) {
      nextCycle = cycle + 1;
      const rand2 = makeRng(seed + nextCycle * 99991);
      const ordering2 = weightedSample(combined, combined.length, (x) => scoreItem(x as any, nowMs, rand2), rand2);

      const needed = limit - slice.length;
      slice = slice.concat(ordering2.slice(0, needed));

      nextPage = 0;
    }

    const maps = userId ? await this.getUserInteractionMaps(userId, slice) : null;

    const feedItems = await Promise.all(slice.map((item) => this.formatFeedItem(item, userId, maps)));

    const nextCursor = encodeCursor({ page: nextPage, seed, cycle: nextCycle });

    return { data: feedItems, cursor: nextCursor, hasMore: true };
  }

  // --------------------------------------------
  // Feed item formatter (FIXED + interaction flags)
  // --------------------------------------------
  private async formatFeedItem(item: any, userId?: string, maps?: any): Promise<FeedItem> {
    const type = item._type as FeedType;

    const authorContext =
      type === "post" && item.postType === "SPONSORED" ? "sponsored" : "standard";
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
      : sanitizeUserWithContext(item.author, authorContext);

    const id = String(item.id);

    const postFlags =
      userId && maps && type === "post"
        ? {
            hasYayed: maps.post.yayed.has(id),
            hasNayed: maps.post.nayed.has(id),
            hasBookmarked: maps.post.bookmarked.has(id),
          }
        : {};

    const primerFlags =
      userId && maps && type === "primer"
        ? {
            hasYayed: maps.primer.yayed.has(id),
            hasNayed: maps.primer.nayed.has(id),
            hasBookmarked: maps.primer.bookmarked.has(id),
          }
        : {};

    const propositionFlags =
      userId && maps && type === "proposition"
        ? {
            hasYayed: maps.proposition.yayed.has(id),
            hasNayed: maps.proposition.nayed.has(id),
            hasBookmarked: maps.proposition.bookmarked.has(id),
            userVote: (() => {
              const optionId = maps.proposition.voteByPropId.get(id) ?? null;
              return optionId ? { optionId } : null;
            })(),
          }
        : type === "proposition"
        ? { userVote: null }
        : {};

    return {
      type,
      data: {
        id: item.id,
        author,
        content: item.content,
        title: item.title,
        propositionCode: item.propositionCode,
        postType: item.postType,
        mediaUrls: item.mediaUrls,
        mediaTypes: item.mediaTypes,
        visibility: item.visibility,
        isAnonymous: item.isAnonymous,
        viewCount: item.viewCount,
        clickCount: item.clickCount,
        linkUrl: item.linkUrl,
        status: item.status,
        approvedAt: item.approvedAt,
        yayCount: item?._count?.yays ?? 0,
        nayCount: item?._count?.nays ?? 0,
        commentCount: item?._count?.comments ?? 0,
        shareCount: item?._count?.shares ?? 0,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,

        ...(postFlags as any),
        ...(primerFlags as any),
        ...(propositionFlags as any),

        options: item.options,
        votingEndsAt: item.votingEndsAt,
        status: item.status,
      },
      createdAt: item.createdAt,
    } as any;
  }

  // (rest of your methods below stay exactly as they are,
  //  unless you also want category/hashtag to include maps — tell me if needed)
}

export const feedService = new FeedService();
