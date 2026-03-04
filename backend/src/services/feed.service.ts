import prisma from "../config/database.js";
import { FeedItem } from "../types/index.js";
import {
  sanitizeUser,
  parsePagination,
  createPaginationMeta,
  sanitizeUserWithContext,
  makeAnonymousUser,
} from "../utils/helpers.js";

type FeedType = "post" | "primer" | "draft" | "proposition" | "adpost";

/** -------------------------------------------------------
 * Helpers (recent > popular > random) for explore/infinite
 * ------------------------------------------------------ */

function sanitizeMedia(urls: any, types: any): { mediaUrls: string[]; mediaTypes: string[] } {
  const rawUrls = Array.isArray(urls) ? urls : [];
  const rawTypes = Array.isArray(types) ? types : [];

  const outUrls: string[] = [];
  const outTypes: string[] = [];

  for (let i = 0; i < rawUrls.length; i++) {
    const u = String(rawUrls[i] ?? "").trim();
    if (!u) continue;
    // Never send inline data: URLs to clients; they can be massive and break UIs/caching.
    if (u.toLowerCase().startsWith("data:")) continue;

    outUrls.push(u);
    outTypes.push(String(rawTypes[i] ?? "").trim());
  }

  return { mediaUrls: outUrls, mediaTypes: outTypes };
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function safeNum(v: any) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function toIdString(v: any): string | null {
  if (!v) return null;
  if (typeof v === "string") return v;
  if (typeof v === "object") {
    if (typeof v.$oid === "string") return v.$oid;
    if (typeof v.toHexString === "function") return v.toHexString();
    if (typeof v.toString === "function") {
      const s = v.toString();
      if (s && s !== "[object Object]") return s;
    }
  }
  return null;
}

function toDateValue(v: any): Date | null {
  if (!v) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v === "string" || typeof v === "number") {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof v === "object") {
    if (v.$date) {
      const d = new Date(v.$date);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  return null;
}

function toNumberValue(v: any): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  if (typeof v === "object") {
    if (typeof v.$numberInt === "string") {
      const n = Number(v.$numberInt);
      return Number.isFinite(n) ? n : null;
    }
    if (typeof v.$numberLong === "string") {
      const n = Number(v.$numberLong);
      return Number.isFinite(n) ? n : null;
    }
  }
  return null;
}

function normalizeRawFeedDoc(doc: any) {
  const id = toIdString(doc?.id) ?? toIdString(doc?._id);
  const authorId = toIdString(doc?.authorId);
  const createdAt = toDateValue(doc?.createdAt);
  const updatedAt = toDateValue(doc?.updatedAt);
  const approvedAt = toDateValue(doc?.approvedAt);
  const votingEndsAt = toDateValue(doc?.votingEndsAt);
  const yayCount = toNumberValue(doc?.yayCount);
  const nayCount = toNumberValue(doc?.nayCount);
  const commentCount = toNumberValue(doc?.commentCount);
  const shareCount = toNumberValue(doc?.shareCount);
  const viewCount = toNumberValue(doc?.viewCount);
  const totalVotes = toNumberValue(doc?.totalVotes);

  return {
    ...doc,
    id: id ?? "",
    authorId: authorId ?? "",
    createdAt: createdAt ?? new Date(0),
    updatedAt: updatedAt ?? null,
    approvedAt: approvedAt ?? null,
    votingEndsAt: votingEndsAt ?? null,
    yayCount: yayCount ?? 0,
    nayCount: nayCount ?? 0,
    commentCount: commentCount ?? 0,
    shareCount: shareCount ?? 0,
    viewCount: viewCount ?? 0,
    totalVotes: totalVotes ?? 0,
  };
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

  const yay = safeNum(item?._count?.yays ?? item?.yayCount);
  const nay = safeNum(item?._count?.nays ?? item?.nayCount);
  const comments = safeNum(item?._count?.comments ?? item?.commentCount);
  const shares = safeNum(item?._count?.shares ?? item?.shareCount);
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
  private async findRecentRaw(
    collection: "Post" | "Primer" | "Draft" | "Proposition" | "AdPost",
    filter: Record<string, unknown>,
    limit: number,
    hint: string
  ) {
    const result = (await (prisma as any).$runCommandRaw({
      find: collection,
      filter,
      sort: { createdAt: -1 },
      limit,
      hint,
    })) as any;

    const docs = (result?.cursor?.firstBatch ?? []) as any[];
    return docs.map((doc) => normalizeRawFeedDoc(doc));
  }

  // Batch-load heavy relations only for the final slice to avoid Prisma Mongo include overhead.
  private async hydrateFeedSlice(items: any[]) {
    if (!items.length) return items;

    const authorIds = Array.from(
      new Set(
        items
          .map((i) => i?.authorId)
          .filter((id) => typeof id === "string" && id.length > 0)
      )
    );

    const propositionIds = items
      .filter((i) => i?._type === "proposition")
      .map((i) => i?.id)
      .filter((id) => typeof id === "string" && id.length > 0);

    const postIds = items
      .filter((i) => i?._type === "post")
      .map((i) => i?.id)
      .filter((id) => typeof id === "string" && id.length > 0);

    const primerIds = items
      .filter((i) => i?._type === "primer")
      .map((i) => i?.id)
      .filter((id) => typeof id === "string" && id.length > 0);

    const draftIds = items
      .filter((i) => i?._type === "draft")
      .map((i) => i?.id)
      .filter((id) => typeof id === "string" && id.length > 0);

    const [authors, options, postCounts, primerCounts, draftCounts, propositionCounts] = await Promise.all([
      authorIds.length
        ? prisma.user.findMany({
            where: { id: { in: authorIds } },
            select: {
              id: true,
              email: true,
              username: true,
              displayName: true,
              avatar: true,
              coverImage: true,
              bio: true,
              location: true,
              timeZone: true,
              website: true,
              isVerified: true,
              isPrivate: true,
              role: true,
              createdAt: true,
            },
          })
        : Promise.resolve([]),
      propositionIds.length
        ? prisma.voteOption.findMany({
            where: { propositionId: { in: propositionIds } },
            orderBy: { order: "asc" },
          })
        : Promise.resolve([]),
      postIds.length
        ? prisma.post.findMany({
            where: { id: { in: postIds } },
            select: {
              id: true,
              _count: { select: { yays: true, nays: true, comments: true, shares: true } },
            },
          })
        : Promise.resolve([]),
      primerIds.length
        ? prisma.primer.findMany({
            where: { id: { in: primerIds } },
            select: {
              id: true,
              _count: { select: { yays: true, nays: true, comments: true, shares: true } },
            },
          })
        : Promise.resolve([]),
      draftIds.length
        ? prisma.draft.findMany({
            where: { id: { in: draftIds } },
            select: {
              id: true,
              _count: { select: { yays: true, nays: true, comments: true, shares: true } },
            },
          })
        : Promise.resolve([]),
      propositionIds.length
        ? prisma.proposition.findMany({
            where: { id: { in: propositionIds } },
            select: {
              id: true,
              _count: { select: { votes: true, yays: true, nays: true, comments: true, shares: true } },
            },
          })
        : Promise.resolve([]),
    ]);

    const authorById = new Map(authors.map((a) => [a.id, a]));
    const optionsByPropId = new Map<string, any[]>();
    const countByKey = new Map<string, any>();

    for (const row of postCounts as any[]) countByKey.set(`post:${String(row.id)}`, row._count);
    for (const row of primerCounts as any[]) countByKey.set(`primer:${String(row.id)}`, row._count);
    for (const row of draftCounts as any[]) countByKey.set(`draft:${String(row.id)}`, row._count);
    for (const row of propositionCounts as any[]) countByKey.set(`proposition:${String(row.id)}`, row._count);

    for (const opt of options as any[]) {
      const key = String(opt.propositionId);
      const arr = optionsByPropId.get(key) ?? [];
      arr.push(opt);
      optionsByPropId.set(key, arr);
    }

    return items.map((item) => {
      const countKey = `${String(item?._type)}:${String(item?.id)}`;
      const hydrated = {
        ...item,
        author: authorById.get(String(item.authorId)) ?? null,
        _count: countByKey.get(countKey) ?? item?._count ?? undefined,
      } as any;

      if (item?._type === "proposition") {
        hydrated.options = optionsByPropId.get(String(item.id)) ?? [];
      }

      return hydrated;
    });
  }

  // --------------------------------------------
  // ✅ NEW: bulk interaction maps (correct for your schema)
  // --------------------------------------------
  private async getUserInteractionMaps(userId: string, items: any[]) {
    const postIds = items.filter((i) => i._type === "post").map((i) => i.id);
    const primerIds = items.filter((i) => i._type === "primer").map((i) => i.id);
    const draftIds = items.filter((i) => i._type === "draft").map((i) => i.id);
    const propIds = items.filter((i) => i._type === "proposition").map((i) => i.id);

    const [
      postYays,
      postNays,
      postBookmarks,
      primerYays,
      primerNays,
      primerBookmarks,
      draftYays,
      draftNays,
      draftBookmarks,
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

      draftIds.length
        ? prisma.yay.findMany({ where: { userId, draftId: { in: draftIds } }, select: { draftId: true } })
        : Promise.resolve([]),
      draftIds.length
        ? prisma.nay.findMany({ where: { userId, draftId: { in: draftIds } }, select: { draftId: true } })
        : Promise.resolve([]),
      draftIds.length
        ? prisma.bookmark.findMany({ where: { userId, draftId: { in: draftIds } }, select: { draftId: true } })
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
      draft: {
        yayed: new Set(draftYays.map((x: any) => String(x.draftId))),
        nayed: new Set(draftNays.map((x: any) => String(x.draftId))),
        bookmarked: new Set(draftBookmarks.map((x: any) => String(x.draftId))),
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

    const [following, associates] = await Promise.all([
      prisma.follow.findMany({
        where: { followerId: userId },
        select: { followingId: true },
      }),
      prisma.associate.findMany({
        where: {
          status: "ACCEPTED" as any,
          OR: [{ initiatorId: userId }, { receiverId: userId }],
        },
        select: { initiatorId: true, receiverId: true },
      }),
    ]);

    const followingIds = following.map((f) => f.followingId);
    const associateIds = Array.from(
      new Set(
        associates
          .flatMap((a) => [a.initiatorId, a.receiverId])
          .filter((id) => id && id !== userId)
      )
    );

    const postOr: any[] = [{ authorId: userId }];
    if (followingIds.length) {
      postOr.push({
        authorId: { in: followingIds },
        visibility: { in: ["PUBLIC", "FOLLOWERS_ONLY"] as any },
      });
    }
    if (associateIds.length) {
      postOr.push({
        authorId: { in: associateIds },
        visibility: { in: ["PUBLIC", "ASSOCIATES_ONLY"] as any },
      });
    }

    const [posts, primers, drafts, propositions, adposts] = await Promise.all([
      prisma.post.findMany({
        where: {
          isArchived: false,
          OR: postOr,
        },
        include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
      prisma.primer.findMany({
        where: {
          status: "ACTIVE" as any,
          isArchived: false,
          OR: postOr,
        },
        include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
      prisma.draft.findMany({
        where: {
          status: "ACTIVE" as any,
          isArchived: false,
          OR: postOr,
        },
        include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
        orderBy: { createdAt: "desc" },
        take: take * 2,
      }),
      prisma.proposition.findMany({
        where: {
          status: "VOTING" as any,
          OR: postOr,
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
      ...drafts.map((p) => ({ ...p, _type: "draft" as const })),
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

    const [posts, primers, drafts] = await Promise.all([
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
      prisma.draft.findMany({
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
      ...drafts.map((p) => ({ ...p, _type: "draft" as const })),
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
    const fetchTake = skip + take;

    const [posts, primers, drafts, propositions, adposts] = await Promise.all([
      this.findRecentRaw("Post", { visibility: "PUBLIC", isArchived: false }, fetchTake, "idx_feed_post"),
      this.findRecentRaw(
        "Primer",
        { visibility: "PUBLIC", status: "ACTIVE", isArchived: false },
        fetchTake,
        "idx_feed_primer"
      ),
      this.findRecentRaw(
        "Draft",
        { visibility: "PUBLIC", status: "ACTIVE", isArchived: false },
        fetchTake,
        "idx_feed_draft"
      ),
      this.findRecentRaw("Proposition", { visibility: "PUBLIC" }, fetchTake, "idx_feed_prop"),
      this.findRecentRaw(
        "AdPost",
        { visibility: "PUBLIC", status: "APPROVED" },
        fetchTake,
        "idx_feed_adpost"
      ),
    ]);

    const combined = [
      ...posts.map((p) => ({ ...p, _type: "post" as const })),
      ...primers.map((p) => ({ ...p, _type: "primer" as const })),
      ...drafts.map((p) => ({ ...p, _type: "draft" as const })),
      ...propositions.map((p) => ({ ...p, _type: "proposition" as const })),
      ...adposts.map((p) => ({ ...p, _type: "adpost" as const })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const pageSlice = combined.slice(skip, skip + take);
    const hydratedSlice = await this.hydrateFeedSlice(pageSlice);

    const maps = userId ? await this.getUserInteractionMaps(userId, hydratedSlice) : null;

    const feedItems = await Promise.all(hydratedSlice.map((item) => this.formatFeedItem(item, userId, maps)));

    const total = combined.length;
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

    const WINDOW = 20;

    const [posts, primers, drafts, propositions, adposts] = await Promise.all([
      this.findRecentRaw("Post", { visibility: "PUBLIC", isArchived: false }, WINDOW, "idx_feed_post"),
      this.findRecentRaw(
        "Primer",
        { visibility: "PUBLIC", status: "ACTIVE", isArchived: false },
        WINDOW,
        "idx_feed_primer"
      ),
      this.findRecentRaw(
        "Draft",
        { visibility: "PUBLIC", status: "ACTIVE", isArchived: false },
        WINDOW,
        "idx_feed_draft"
      ),
      this.findRecentRaw("Proposition", { visibility: "PUBLIC" }, WINDOW, "idx_feed_prop"),
      this.findRecentRaw("AdPost", { visibility: "PUBLIC", status: "APPROVED" }, WINDOW, "idx_feed_adpost"),
    ]);

    const combined = [
      ...posts.map((p) => ({ ...p, _type: "post" as const })),
      ...primers.map((p) => ({ ...p, _type: "primer" as const })),
      ...drafts.map((p) => ({ ...p, _type: "draft" as const })),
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

    const hydratedSlice = await this.hydrateFeedSlice(slice);
    const maps = userId ? await this.getUserInteractionMaps(userId, hydratedSlice) : null;

    const feedItems = await Promise.all(hydratedSlice.map((item) => this.formatFeedItem(item, userId, maps)));

    const nextCursor = encodeCursor({ page: nextPage, seed, cycle: nextCycle });

    return { data: feedItems, cursor: nextCursor, hasMore: true };
  }

  // --------------------------------------------
  // Category feed (primers + drafts + propositions)
  // --------------------------------------------
  async getCategoryFeed(category: string, userId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);
    const cleanCategory =
      typeof category === "string" && category !== "" && category !== "All" && category !== "undefined"
        ? category
        : undefined;

    const whereCategory = cleanCategory ? { category: cleanCategory as any } : {};
    const fetchTake = skip + take;

    const [primers, drafts, propositions] = await Promise.all([
      prisma.primer.findMany({
        where: {
          visibility: "PUBLIC" as any,
          status: "ACTIVE" as any,
          isArchived: false,
          ...whereCategory,
        },
        include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
        orderBy: { createdAt: "desc" },
        take: fetchTake,
      }),
      prisma.draft.findMany({
        where: {
          visibility: "PUBLIC" as any,
          status: "ACTIVE" as any,
          isArchived: false,
          ...whereCategory,
        },
        include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
        orderBy: { createdAt: "desc" },
        take: fetchTake,
      }),
      prisma.proposition.findMany({
        where: { visibility: "PUBLIC" as any, ...whereCategory } as any,
        include: {
          author: true,
          options: { orderBy: { order: "asc" } },
          _count: { select: { votes: true, yays: true, nays: true, comments: true, shares: true } },
        },
        orderBy: { createdAt: "desc" },
        take: fetchTake,
      }),
    ]);

    const combined = [
      ...primers.map((p) => ({ ...p, _type: "primer" as const })),
      ...drafts.map((p) => ({ ...p, _type: "draft" as const })),
      ...propositions.map((p) => ({ ...p, _type: "proposition" as const })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const pageSlice = combined.slice(skip, skip + take);
    const maps = userId ? await this.getUserInteractionMaps(userId, pageSlice) : null;
    const feedItems = await Promise.all(pageSlice.map((item) => this.formatFeedItem(item, userId, maps)));

    return {
      data: feedItems,
      pagination: createPaginationMeta(combined.length, currentPage, currentLimit),
    };
  }

  // --------------------------------------------
  // Hashtag feed (posts + primers + drafts + propositions)
  // --------------------------------------------
  async getHashtagFeed(tag: string, userId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);
    const cleanTag = typeof tag === "string" ? tag.toLowerCase() : "";

    if (!cleanTag) {
      return { data: [], pagination: createPaginationMeta(0, currentPage, currentLimit) };
    }

    const hashtag = await prisma.hashtag.findUnique({ where: { tag: cleanTag } });
    if (!hashtag) {
      return { data: [], pagination: createPaginationMeta(0, currentPage, currentLimit) };
    }

    const [postLinks, primerLinks, draftLinks, propositionLinks] = await Promise.all([
      prisma.postHashtag.findMany({ where: { hashtagId: hashtag.id }, select: { postId: true } }),
      prisma.primerHashtag.findMany({ where: { hashtagId: hashtag.id }, select: { primerId: true } }),
      prisma.draftHashtag.findMany({ where: { hashtagId: hashtag.id }, select: { draftId: true } }),
      prisma.propositionHashtag.findMany({ where: { hashtagId: hashtag.id }, select: { propositionId: true } }),
    ]);

    const postIds = postLinks.map((x) => x.postId);
    const primerIds = primerLinks.map((x) => x.primerId);
    const draftIds = draftLinks.map((x) => x.draftId);
    const propositionIds = propositionLinks.map((x) => x.propositionId);

    const fetchTake = skip + take;

    const [posts, primers, drafts, propositions] = await Promise.all([
      postIds.length
        ? prisma.post.findMany({
            where: { id: { in: postIds }, visibility: "PUBLIC" as any, isArchived: false },
            include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
            orderBy: { createdAt: "desc" },
            take: fetchTake,
          })
        : Promise.resolve([]),
      primerIds.length
        ? prisma.primer.findMany({
            where: {
              id: { in: primerIds },
              visibility: "PUBLIC" as any,
              status: "ACTIVE" as any,
              isArchived: false,
            },
            include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
            orderBy: { createdAt: "desc" },
            take: fetchTake,
          })
        : Promise.resolve([]),
      draftIds.length
        ? prisma.draft.findMany({
            where: {
              id: { in: draftIds },
              visibility: "PUBLIC" as any,
              status: "ACTIVE" as any,
              isArchived: false,
            },
            include: { author: true, _count: { select: { yays: true, nays: true, comments: true, shares: true } } },
            orderBy: { createdAt: "desc" },
            take: fetchTake,
          })
        : Promise.resolve([]),
      propositionIds.length
        ? prisma.proposition.findMany({
            where: { id: { in: propositionIds }, visibility: "PUBLIC" as any } as any,
            include: {
              author: true,
              options: { orderBy: { order: "asc" } },
              _count: { select: { votes: true, yays: true, nays: true, comments: true, shares: true } },
            },
            orderBy: { createdAt: "desc" },
            take: fetchTake,
          })
        : Promise.resolve([]),
    ]);

    const combined = [
      ...posts.map((p) => ({ ...p, _type: "post" as const })),
      ...primers.map((p) => ({ ...p, _type: "primer" as const })),
      ...drafts.map((p) => ({ ...p, _type: "draft" as const })),
      ...propositions.map((p) => ({ ...p, _type: "proposition" as const })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const pageSlice = combined.slice(skip, skip + take);
    const maps = userId ? await this.getUserInteractionMaps(userId, pageSlice) : null;
    const feedItems = await Promise.all(pageSlice.map((item) => this.formatFeedItem(item, userId, maps)));

    return {
      data: feedItems,
      pagination: createPaginationMeta(combined.length, currentPage, currentLimit),
    };
  }

  // --------------------------------------------
  // Trending hashtags
  // --------------------------------------------
  async getTrendingHashtags(limit: number = 10) {
    const take = Math.max(1, Math.min(Number(limit) || 10, 50));
    const hashtags = await prisma.hashtag.findMany({
      orderBy: { usageCount: "desc" },
      take,
    });
    return hashtags.map((h) => ({ id: h.id, tag: h.tag, usageCount: h.usageCount }));
  }

  // --------------------------------------------
  // Feed item formatter (FIXED + interaction flags)
  // --------------------------------------------
  private async formatFeedItem(item: any, userId?: string, maps?: any): Promise<FeedItem> {
    const type = item._type as FeedType;
    const media = sanitizeMedia(item.mediaUrls, item.mediaTypes);

    const authorContext =
      type === "post" && item.postType === "SPONSORED" ? "sponsored" : "standard";
    const author = item.isAnonymous
      ? makeAnonymousUser({ createdAt: item.createdAt })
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

    const draftFlags =
      userId && maps && type === "draft"
        ? {
            hasYayed: maps.draft.yayed.has(id),
            hasNayed: maps.draft.nayed.has(id),
            hasBookmarked: maps.draft.bookmarked.has(id),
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
        mediaUrls: media.mediaUrls,
        mediaTypes: media.mediaTypes,
        visibility: item.visibility,
        isAnonymous: item.isAnonymous,
        viewCount: item.viewCount,
        clickCount: item.clickCount,
        linkUrl: item.linkUrl,
        status: item.status,
        approvedAt: item.approvedAt,
        yayCount: item?._count?.yays ?? item?.yayCount ?? 0,
        nayCount: item?._count?.nays ?? item?.nayCount ?? 0,
        commentCount: item?._count?.comments ?? item?.commentCount ?? 0,
        shareCount: item?._count?.shares ?? item?.shareCount ?? 0,
        totalVotes: item?._count?.votes ?? item?.totalVotes ?? 0,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,

        ...(postFlags as any),
        ...(primerFlags as any),
        ...(draftFlags as any),
        ...(propositionFlags as any),

        options: item.options,
        votingEndsAt: item.votingEndsAt,
      },
      createdAt: item.createdAt,
    } as any;
  }

  // (rest of your methods below stay exactly as they are,
  //  unless you also want category/hashtag to include maps — tell me if needed)
}

export const feedService = new FeedService();
