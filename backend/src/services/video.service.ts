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
            _count: { select: { subscribers: true, videos: true } },
          },
        },
        uploader: true,
      },
    });

    if (!video) throw new AppError("Video not found", 404);

    let hasYayed = false;
    let hasNayed = false;
    if (currentUserId) {
      const [yay, nay] = await Promise.all([
        prisma.videoYay.findUnique({
          where: { videoId_userId: { videoId, userId: currentUserId } },
        }),
        prisma.videoNay.findUnique({
          where: { videoId_userId: { videoId, userId: currentUserId } },
        }),
      ]);
      hasYayed = !!yay;
      hasNayed = !!nay;
    }

    const [yayCount, nayCount] = await Promise.all([
      prisma.videoYay.count({ where: { videoId } }),
      prisma.videoNay.count({ where: { videoId } }),
    ]);

    return {
      ...video,
      uploader: sanitizeUser(video.uploader),
      channel: {
        ...video.channel,
        owner: sanitizeUser(video.channel.owner),
        subscribersCount: video.channel._count.subscribers,
        videosCount: video.channel._count.videos,
      },
      yayCount,
      nayCount,
      hasYayed,
      hasNayed,
    };
  }

  async list(
    page?: number,
    limit?: number,
    filters?: { q?: string; category?: string; channelId?: string }
  ) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit, 24, 100);

    const whereClause: any = { isPublic: true };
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
}

export const videoService = new VideoService();
