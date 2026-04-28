import prisma from "../config/database.js";
import { AppError, parsePagination, createPaginationMeta, sanitizeUser } from "../utils/helpers.js";

export type VideoInput = {
  channelId: string;
  title: string;
  description?: string;
  mediaUrl: string;
  mediaType: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  category?: string;
  isPublic?: boolean;
};

export class VideoService {
  async create(userId: string, data: VideoInput) {
    const channel = await prisma.channel.findUnique({ where: { id: data.channelId } });
    if (!channel) throw new AppError("Channel not found", 404);
    if (channel.ownerId !== userId) throw new AppError("Only the channel owner can upload", 403);

    const video = await prisma.video.create({
      data: {
        channelId: data.channelId,
        uploaderId: userId,
        title: data.title.trim(),
        description: data.description?.trim() || null,
        mediaUrl: data.mediaUrl,
        mediaType: data.mediaType,
        thumbnailUrl: data.thumbnailUrl || null,
        durationSeconds: data.durationSeconds ?? null,
        category: data.category?.trim() || null,
        isPublic: data.isPublic ?? true,
      },
      include: {
        channel: true,
        uploader: true,
      },
    });

    return {
      ...video,
      channel: {
        ...video.channel,
      },
      uploader: sanitizeUser(video.uploader),
    };
  }

  async getById(videoId: string, currentUserId?: string) {
    const video = await prisma.video.findUnique({
      where: { id: videoId },
      include: {
        channel: {
          include: {
            owner: true,
            _count: { select: { channelSubscriptions: true, videos: true } },
          },
        },
        uploader: true,
      },
    });

    if (!video) throw new AppError("Video not found", 404);

    let hasYayed = false;
    let hasNayed = false;
    let hasFavorited = false;
    if (currentUserId) {
      const [yay, nay, favorite] = await Promise.all([
        prisma.videoYay.findUnique({
          where: { videoId_userId: { videoId, userId: currentUserId } },
        }),
        prisma.videoNay.findUnique({
          where: { videoId_userId: { videoId, userId: currentUserId } },
        }),
        prisma.videoFavorite.findUnique({
          where: { videoId_userId: { videoId, userId: currentUserId } },
        }),
      ]);
      hasYayed = !!yay;
      hasNayed = !!nay;
      hasFavorited = !!favorite;
    }

    const [yayCount, nayCount, commentCount] = await Promise.all([
      prisma.videoYay.count({ where: { videoId } }),
      prisma.videoNay.count({ where: { videoId } }),
      prisma.comment.count({ where: { videoId } }),
    ]);

    return {
      ...video,
      uploader: sanitizeUser((video as any).uploader),
      channel: {
        ...(video as any).channel,
        owner: sanitizeUser((video as any).channel?.owner),
        subscribersCount: (video as any).channel?._count?.channelSubscriptions ?? 0,
        videosCount: (video as any).channel?._count?.videos ?? 0,
      },
      yayCount,
      nayCount,
      commentCount,
      hasYayed,
      hasNayed,
      hasFavorited,
    };
  }

  async list(
    page?: number,
    limit?: number,
    filters?: { q?: string; category?: string; channelId?: string; includePrivate?: boolean }
  ) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit, 24, 100);

    const whereClause: any = filters?.includePrivate ? {} : { isPublic: true };
    if (filters?.channelId) whereClause.channelId = filters.channelId;
    if (filters?.category && filters.category !== "All") whereClause.category = filters.category;
    if (filters?.q) {
      whereClause.OR = [
        { title: { contains: filters.q, mode: "insensitive" } },
        { description: { contains: filters.q, mode: "insensitive" } },
      ];
    }

    const [videos, total] = await Promise.all([
      prisma.video.findMany({
        where: whereClause,
        include: {
          channel: true,
          uploader: true,
        },
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.video.count({ where: whereClause }),
    ]);

    return {
      data: videos.map((v) => ({
        ...v,
        uploader: sanitizeUser(v.uploader),
        channel: v.channel,
      })),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async listByChannel(channelId: string, page?: number, limit?: number) {
    return this.list(page, limit, { channelId });
  }

  async listByChannelForUser(channelId: string, userId?: string, page?: number, limit?: number) {
    if (!userId) return this.list(page, limit, { channelId });
    const channel = await prisma.channel.findUnique({ where: { id: channelId }, select: { ownerId: true } });
    const includePrivate = channel?.ownerId === userId;
    return this.list(page, limit, { channelId, includePrivate });
  }

  async update(videoId: string, userId: string, data: Partial<VideoInput>) {
    const video = await prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new AppError("Video not found", 404);
    if (video.uploaderId !== userId) throw new AppError("Not authorized", 403);

    await prisma.video.update({
      where: { id: videoId },
      data: {
        title: typeof data.title === "string" ? data.title.trim() : undefined,
        description: typeof data.description === "string" ? data.description.trim() : undefined,
        thumbnailUrl: typeof data.thumbnailUrl === "string" ? data.thumbnailUrl : undefined,
        category: typeof data.category === "string" ? data.category.trim() : undefined,
        isPublic: typeof data.isPublic === "boolean" ? data.isPublic : undefined,
      },
    });

    return this.getById(videoId, userId);
  }

  async view(videoId: string) {
    const video = await prisma.video.update({
      where: { id: videoId },
      data: { viewCount: { increment: 1 } },
    });
    return { viewCount: video.viewCount };
  }

  async yay(videoId: string, userId: string) {
    const video = await prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new AppError("Video not found", 404);

    await prisma.videoNay.deleteMany({ where: { videoId, userId } });
    await prisma.videoYay.upsert({
      where: { videoId_userId: { videoId, userId } },
      update: {},
      create: { videoId, userId },
    });

    const [yayCount, nayCount] = await Promise.all([
      prisma.videoYay.count({ where: { videoId } }),
      prisma.videoNay.count({ where: { videoId } }),
    ]);

    return { yayCount, nayCount };
  }

  async removeYay(videoId: string, userId: string) {
    await prisma.videoYay.deleteMany({ where: { videoId, userId } });
    const [yayCount, nayCount] = await Promise.all([
      prisma.videoYay.count({ where: { videoId } }),
      prisma.videoNay.count({ where: { videoId } }),
    ]);
    return { yayCount, nayCount };
  }

  async nay(videoId: string, userId: string) {
    const video = await prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new AppError("Video not found", 404);

    await prisma.videoYay.deleteMany({ where: { videoId, userId } });
    await prisma.videoNay.upsert({
      where: { videoId_userId: { videoId, userId } },
      update: {},
      create: { videoId, userId },
    });

    const [yayCount, nayCount] = await Promise.all([
      prisma.videoYay.count({ where: { videoId } }),
      prisma.videoNay.count({ where: { videoId } }),
    ]);

    return { yayCount, nayCount };
  }

  async removeNay(videoId: string, userId: string) {
    await prisma.videoNay.deleteMany({ where: { videoId, userId } });
    const [yayCount, nayCount] = await Promise.all([
      prisma.videoYay.count({ where: { videoId } }),
      prisma.videoNay.count({ where: { videoId } }),
    ]);
    return { yayCount, nayCount };
  }

  async favorite(videoId: string, userId: string) {
    const video = await prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new AppError("Video not found", 404);

    await prisma.videoFavorite.upsert({
      where: { videoId_userId: { videoId, userId } },
      update: {},
      create: { videoId, userId },
    });

    return { favorited: true };
  }

  async removeFavorite(videoId: string, userId: string) {
    await prisma.videoFavorite.deleteMany({ where: { videoId, userId } });
    return { favorited: false };
  }

  async listFavorites(userId: string) {
    const rows = await prisma.videoFavorite.findMany({
      where: { userId },
      include: {
        video: {
          include: { channel: true, uploader: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const videos = rows
      .map((row) => row.video)
      .filter((video) => video && (video.isPublic || video.uploaderId === userId));

    return videos.map((v) => ({
      ...v,
      uploader: sanitizeUser(v.uploader),
      channel: v.channel,
    }));
  }
}

export const videoService = new VideoService();
