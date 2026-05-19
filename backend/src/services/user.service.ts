import prisma from "../config/database.js";
import { cacheHelpers } from "../config/redis.js";
import { SafeUser, UserProfile } from "../types/index.js";
import {
  sanitizeUser,
  AppError,
  parsePagination,
  createPaginationMeta,
} from "../utils/helpers.js";

export class UserService {
  // Get user by ID
  async getById(userId: string, currentUserId?: string): Promise<UserProfile> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    const isOwner = currentUserId === userId;

    // Counts (do NOT use filtered _count - Prisma doesn't support where inside _count.select)
    const [
      followersCount,
      followingCount,
      postsCount,
      primersCount,
      draftsCount,
      propositionsCount,
      votesCount,
      associatesCount,
    ] = await Promise.all([
      prisma.follow.count({ where: { followingId: userId } }),
      prisma.follow.count({ where: { followerId: userId } }),
      prisma.post.count({
        where: isOwner
          ? { authorId: userId }
          : { authorId: userId, visibility: "PUBLIC", isArchived: false },
      }),
      prisma.primer.count({
        where: isOwner
          ? { authorId: userId }
          : {
              authorId: userId,
              visibility: "PUBLIC",
            },
      }),
      prisma.draft.count({
        where: isOwner
          ? { authorId: userId }
          : {
              authorId: userId,
              visibility: "PUBLIC",
            },
      }),
      prisma.proposition.count({
        where: isOwner ? { authorId: userId } : { authorId: userId, visibility: "PUBLIC" },
      }),
      prisma.vote.count({ where: { userId } }),
      prisma.associate.count({
        where: {
          status: "ACCEPTED",
          OR: [{ initiatorId: userId }, { receiverId: userId }],
        },
      }),
    ]);

      let isFollowing = false;
      let isAssociate = false;
      let isAssociatePending = false;
      let isBlocked = false;

    if (currentUserId && currentUserId !== userId) {
        const [followRecord, associateRecord, blockRecord] = await Promise.all([
          prisma.follow.findUnique({
            where: {
              followerId_followingId: {
                followerId: currentUserId,
                followingId: userId,
              },
            },
          }),
          prisma.associate.findFirst({
            where: {
              status: { in: ["ACCEPTED", "PENDING"] },
              OR: [
                { initiatorId: currentUserId, receiverId: userId },
                { initiatorId: userId, receiverId: currentUserId },
              ],
            },
          }),
          prisma.block.findFirst({
          where: {
            OR: [
              { blockerId: currentUserId, blockedId: userId },
              { blockerId: userId, blockedId: currentUserId },
            ],
          },
        }),
      ]);

      isFollowing = !!followRecord;
        isAssociate = associateRecord?.status === "ACCEPTED";
        isAssociatePending =
          associateRecord?.status === "PENDING" &&
          associateRecord?.initiatorId === currentUserId;
        isBlocked = !!blockRecord;
      }

      return {
        ...sanitizeUser(user),
        followersCount,
        followingCount,
        associatesCount,
        postsCount,
        primersCount,
        draftsCount,
        propositionsCount,
        votesCount,
        isFollowing,
        isAssociate,
        isAssociatePending,
        isBlocked,
      };
    }

  // Get user by username
  async getByUsername(username: string, currentUserId?: string): Promise<UserProfile> {
    const user = await prisma.user.findUnique({
      where: { username: username.toLowerCase() },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    return this.getById(user.id, currentUserId);
  }

  // Get user by Matrix user ID
  async getByMatrixUserId(matrixUserId: string, currentUserId?: string): Promise<UserProfile> {
    const user = await prisma.user.findFirst({
      where: { matrixUserId },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    return this.getById(user.id, currentUserId);
  }

  // Update profile
  async updateProfile(
    userId: string,
    data: Partial<{
      displayName: string;
      bio: string;
      location: string;
      timeZone: string;
      website: string;
      avatar: string;
      coverImage: string;
      isPrivate: boolean;
      isAnonymousMode: boolean;
    }>
  ): Promise<SafeUser> {
    const user = await prisma.user.update({
      where: { id: userId },
      data,
    });

    await cacheHelpers.del(`user:${userId}`);
    return sanitizeUser(user);
  }

  // Follow user
  async follow(followerId: string, followingId: string): Promise<void> {
    if (followerId === followingId) {
      throw new AppError("Cannot follow yourself", 400);
    }

    const isBlocked = await prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: followerId, blockedId: followingId },
          { blockerId: followingId, blockedId: followerId },
        ],
      },
    });

    if (isBlocked) {
      throw new AppError("Cannot follow this user", 400);
    }

    await prisma.follow.create({
      data: { followerId, followingId },
    });

    await prisma.notification.create({
      data: {
        receiverId: followingId,
        senderId: followerId,
        type: "NEW_FOLLOWER",
        title: "New Follower",
        body: "Someone started following you",
      },
    });
  }

  async unfollow(followerId: string, followingId: string): Promise<void> {
    await prisma.follow.delete({
      where: {
        followerId_followingId: { followerId, followingId },
      },
    });
  }

  async getFollowers(userId: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } =
      parsePagination(page, limit);

    const [followers, total] = await Promise.all([
      prisma.follow.findMany({
        where: { followingId: userId },
        include: { follower: true },
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.follow.count({ where: { followingId: userId } }),
    ]);

    return {
      data: followers.map((f) => sanitizeUser(f.follower)),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async getFollowing(userId: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } =
      parsePagination(page, limit);

    const [following, total] = await Promise.all([
      prisma.follow.findMany({
        where: { followerId: userId },
        include: { following: true },
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.follow.count({ where: { followerId: userId } }),
    ]);

    return {
      data: following.map((f) => sanitizeUser(f.following)),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async sendAssociateRequest(initiatorId: string, receiverId: string): Promise<void> {
    if (initiatorId === receiverId) {
      throw new AppError("Cannot send associate request to yourself", 400);
    }

    const existing = await prisma.associate.findFirst({
      where: {
        OR: [
          { initiatorId, receiverId },
          { initiatorId: receiverId, receiverId: initiatorId },
        ],
      },
    });

    if (existing) {
      if (existing.status === "ACCEPTED") throw new AppError("Already associates", 400);
      if (existing.status === "PENDING") throw new AppError("Request already pending", 400);
    }

    const assoc = await prisma.associate.create({
      data: { initiatorId, receiverId, status: "PENDING" },
    });

    await prisma.notification.create({
      data: {
        receiverId,
        senderId: initiatorId,
        type: "ASSOCIATE_REQUEST",
        title: "Associate Request",
        body: "Someone wants to become your associate",
        data: { requestId: assoc.id },
      },
    });
  }

  async acceptAssociateRequest(userId: string, requestId: string): Promise<void> {
    const request = await prisma.associate.findFirst({
      where: { id: requestId, receiverId: userId, status: "PENDING" },
    });

    if (!request) throw new AppError("Request not found", 404);

    await prisma.associate.update({
      where: { id: requestId },
      data: { status: "ACCEPTED" },
    });

    await prisma.notification.create({
      data: {
        receiverId: request.initiatorId,
        senderId: userId,
        type: "ASSOCIATE_ACCEPTED",
        title: "Associate Request Accepted",
        body: "Your associate request was accepted",
        data: { requestId: request.id },
      },
    });
  }

  async rejectAssociateRequest(userId: string, requestId: string): Promise<void> {
    await prisma.associate.updateMany({
      where: { id: requestId, receiverId: userId, status: "PENDING" },
      data: { status: "REJECTED" },
    });
  }

    async removeAssociate(userId: string, associateId: string): Promise<void> {
      await prisma.associate.deleteMany({
        where: {
          status: { in: ["ACCEPTED", "PENDING"] },
          OR: [
            { initiatorId: userId, receiverId: associateId },
            { initiatorId: associateId, receiverId: userId },
          ],
        },
      });
    }

  async getAssociates(userId: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } =
      parsePagination(page, limit);

    const [associates, total] = await Promise.all([
      prisma.associate.findMany({
        where: {
          status: "ACCEPTED",
          OR: [{ initiatorId: userId }, { receiverId: userId }],
        },
        include: { initiator: true, receiver: true },
        skip,
        take,
        orderBy: { updatedAt: "desc" },
      }),
      prisma.associate.count({
        where: {
          status: "ACCEPTED",
          OR: [{ initiatorId: userId }, { receiverId: userId }],
        },
      }),
    ]);

    const users = associates.map((a) =>
      sanitizeUser(a.initiatorId === userId ? a.receiver : a.initiator)
    );

    return {
      data: users,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async getPendingRequests(userId: string) {
    const requests = await prisma.associate.findMany({
      where: { receiverId: userId, status: "PENDING" },
      include: { initiator: true },
      orderBy: { createdAt: "desc" },
    });

    return requests.map((r) => ({
      id: r.id,
      user: sanitizeUser(r.initiator),
      createdAt: r.createdAt,
    }));
  }

  async getSentPendingRequests(userId: string) {
    const requests = await prisma.associate.findMany({
      where: { initiatorId: userId, status: "PENDING" },
      include: { receiver: true },
      orderBy: { createdAt: "desc" },
    });
    return requests.map((r) => ({
      id: r.id,
      user: sanitizeUser(r.receiver),
      createdAt: r.createdAt,
    }));
  }

  async blockUser(blockerId: string, blockedId: string): Promise<void> {
    if (blockerId === blockedId) throw new AppError("Cannot block yourself", 400);

    await prisma.block.create({ data: { blockerId, blockedId } });

    await Promise.all([
      prisma.follow.deleteMany({
        where: {
          OR: [
            { followerId: blockerId, followingId: blockedId },
            { followerId: blockedId, followingId: blockerId },
          ],
        },
      }),
      prisma.associate.deleteMany({
        where: {
          OR: [
            { initiatorId: blockerId, receiverId: blockedId },
            { initiatorId: blockedId, receiverId: blockerId },
          ],
        },
      }),
    ]);
  }

  async unblockUser(blockerId: string, blockedId: string): Promise<void> {
    await prisma.block.deleteMany({ where: { blockerId, blockedId } });
  }

  async getBlockedUsers(userId: string) {
    const blocks = await prisma.block.findMany({
      where: { blockerId: userId },
      include: { blocked: true },
      orderBy: { createdAt: "desc" },
    });

    return blocks.map((b) => sanitizeUser(b.blocked));
  }

  async updateFcmToken(userId: string, fcmToken: string): Promise<void> {
    await prisma.user.update({ where: { id: userId }, data: { fcmToken } });
  }

  async searchUsers(query: string, currentUserId?: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } =
      parsePagination(page, limit);

    const whereClause: any = {
      OR: [
        { username: { contains: query, mode: "insensitive" } },
        { displayName: { contains: query, mode: "insensitive" } },
      ],
    };

    if (currentUserId) {
      whereClause.NOT = {
        OR: [
          { blocking: { some: { blockedId: currentUserId } } },
          { blockedBy: { some: { blockerId: currentUserId } } },
        ],
      };
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where: whereClause,
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.user.count({ where: whereClause }),
    ]);

    return {
      data: users.map(sanitizeUser),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async getSuggestedUsers(userId: string, limit: number = 10) {
    const max = Math.max(1, Number(limit) || 10);

    const [associations, blocks, following] = await Promise.all([
      prisma.associate.findMany({
        where: {
          status: { in: ["ACCEPTED", "PENDING", "REJECTED"] },
          OR: [{ initiatorId: userId }, { receiverId: userId }],
        },
        select: { initiatorId: true, receiverId: true },
      }),
      prisma.block.findMany({
        where: {
          OR: [{ blockerId: userId }, { blockedId: userId }],
        },
        select: { blockerId: true, blockedId: true },
      }),
      prisma.follow.findMany({
        where: { followerId: userId },
        select: { followingId: true },
      }),
    ]);

    const excludeIds = new Set<string>([userId]);

    for (const assoc of associations) {
      excludeIds.add(assoc.initiatorId);
      excludeIds.add(assoc.receiverId);
    }

    for (const block of blocks) {
      excludeIds.add(block.blockerId);
      excludeIds.add(block.blockedId);
    }

    const followingIds = following.map((f) => f.followingId);

    let candidateIds: string[] = [];
    if (followingIds.length > 0) {
      const secondDegree = await prisma.follow.findMany({
        where: { followerId: { in: followingIds } },
        select: { followingId: true },
        take: max * 5,
      });
      candidateIds = secondDegree
        .map((f) => f.followingId)
        .filter((id) => id && !excludeIds.has(id));
    }

    const uniqueCandidateIds = Array.from(new Set(candidateIds));

    const primary = uniqueCandidateIds.length
      ? await prisma.user.findMany({
          where: { id: { in: uniqueCandidateIds, not: userId } },
          take: max,
          orderBy: { createdAt: "desc" },
        })
      : [];

    const remaining = Math.max(0, max - primary.length);
    if (remaining === 0) {
      return primary.map(sanitizeUser);
    }

    const extra = await prisma.user.findMany({
      where: {
        id: {
          notIn: Array.from(
            new Set([
              ...excludeIds,
              ...primary.map((u) => u.id),
            ])
          ),
        },
      },
      take: remaining,
      orderBy: { createdAt: "desc" },
    });

    return [...primary, ...extra].map(sanitizeUser);
  }
}

export const userService = new UserService();
