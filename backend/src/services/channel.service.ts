import prisma from "../config/database.js";
import { AppError, generateSlug, sanitizeUser } from "../utils/helpers.js";

export type ChannelInput = {
  name: string;
  description?: string;
  avatar?: string;
};

export class ChannelService {
  async create(ownerId: string, data: ChannelInput) {
    const rawName = String(data.name || "").trim();
    if (!rawName) throw new AppError("Channel name is required", 400);

    const baseSlug = generateSlug(rawName);
    if (!baseSlug) throw new AppError("Invalid channel name", 400);

    let slug = baseSlug;
    for (let i = 0; i < 5; i += 1) {
      const exists = await prisma.channel.findUnique({ where: { slug } });
      if (!exists) break;
      slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
    }
    const finalExists = await prisma.channel.findUnique({ where: { slug } });
    if (finalExists) {
      throw new AppError("Unable to generate unique channel slug", 409);
    }

    const channel = await prisma.channel.create({
      data: {
        ownerId,
        name: rawName,
        slug,
        description: data.description?.trim() || null,
        avatar: data.avatar?.trim() || null,
      },
      include: {
        owner: true,
        _count: { select: { videos: true, channelSubscriptions: true } },
      },
    });

    return {
      ...channel,
      owner: sanitizeUser(channel.owner),
      subscribersCount: channel._count.channelSubscriptions,
      videosCount: channel._count.videos,
    };
  }

  async listByOwner(ownerId: string) {
    const channels = await prisma.channel.findMany({
      where: { ownerId },
      include: {
        owner: true,
        _count: { select: { videos: true, channelSubscriptions: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return channels.map((channel) => ({
      ...channel,
      owner: sanitizeUser(channel.owner),
      subscribersCount: channel._count.channelSubscriptions,
      videosCount: channel._count.videos,
    }));
  }

  async getById(channelId: string, currentUserId?: string) {
    const channel = await prisma.channel.findUnique({
      where: { id: channelId },
      include: {
        owner: true,
        _count: { select: { videos: true, channelSubscriptions: true } },
      },
    });

    if (!channel) throw new AppError("Channel not found", 404);

    let isSubscribed = false;
    let hasYayed = false;
    let hasNayed = false;
    if (currentUserId) {
      const sub = await prisma.channelSubscription.findUnique({
        where: {
          channelId_userId: { channelId, userId: currentUserId },
        },
      });
      isSubscribed = !!sub;

      const [yay, nay] = await Promise.all([
        prisma.channelYay.findUnique({
          where: { channelId_userId: { channelId, userId: currentUserId } },
        }),
        prisma.channelNay.findUnique({
          where: { channelId_userId: { channelId, userId: currentUserId } },
        }),
      ]);
      hasYayed = !!yay;
      hasNayed = !!nay;
    }

    const [yayCount, nayCount] = await Promise.all([
      prisma.channelYay.count({ where: { channelId } }),
      prisma.channelNay.count({ where: { channelId } }),
    ]);

    return {
      ...channel,
      owner: sanitizeUser(channel.owner),
      subscribersCount: channel._count.channelSubscriptions,
      videosCount: channel._count.videos,
      isSubscribed,
      yayCount,
      nayCount,
      hasYayed,
      hasNayed,
    };
  }

  async subscribe(channelId: string, userId: string) {
    const channel = await prisma.channel.findUnique({ where: { id: channelId } });
    if (!channel) throw new AppError("Channel not found", 404);

    await prisma.channelSubscription.upsert({
      where: { channelId_userId: { channelId, userId } },
      update: {},
      create: { channelId, userId },
    });
  }

  async unsubscribe(channelId: string, userId: string) {
    await prisma.channelSubscription.deleteMany({
      where: { channelId, userId },
    });
  }

  async yay(channelId: string, userId: string) {
    const channel = await prisma.channel.findUnique({ where: { id: channelId } });
    if (!channel) throw new AppError("Channel not found", 404);

    await prisma.channelNay.deleteMany({ where: { channelId, userId } });
    await prisma.channelYay.upsert({
      where: { channelId_userId: { channelId, userId } },
      update: {},
      create: { channelId, userId },
    });

    const [yayCount, nayCount] = await Promise.all([
      prisma.channelYay.count({ where: { channelId } }),
      prisma.channelNay.count({ where: { channelId } }),
    ]);

    return { yayCount, nayCount };
  }

  async removeYay(channelId: string, userId: string) {
    await prisma.channelYay.deleteMany({ where: { channelId, userId } });
    const [yayCount, nayCount] = await Promise.all([
      prisma.channelYay.count({ where: { channelId } }),
      prisma.channelNay.count({ where: { channelId } }),
    ]);
    return { yayCount, nayCount };
  }

  async nay(channelId: string, userId: string) {
    const channel = await prisma.channel.findUnique({ where: { id: channelId } });
    if (!channel) throw new AppError("Channel not found", 404);

    await prisma.channelYay.deleteMany({ where: { channelId, userId } });
    await prisma.channelNay.upsert({
      where: { channelId_userId: { channelId, userId } },
      update: {},
      create: { channelId, userId },
    });

    const [yayCount, nayCount] = await Promise.all([
      prisma.channelYay.count({ where: { channelId } }),
      prisma.channelNay.count({ where: { channelId } }),
    ]);

    return { yayCount, nayCount };
  }

  async removeNay(channelId: string, userId: string) {
    await prisma.channelNay.deleteMany({ where: { channelId, userId } });
    const [yayCount, nayCount] = await Promise.all([
      prisma.channelYay.count({ where: { channelId } }),
      prisma.channelNay.count({ where: { channelId } }),
    ]);
    return { yayCount, nayCount };
  }

  async listSubscriptions(userId: string, limit: number = 20) {
    const subs = await prisma.channelSubscription.findMany({
      where: { userId },
      include: {
        channel: {
          include: {
            owner: true,
            _count: { select: { videos: true, channelSubscriptions: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: Math.max(1, Math.min(limit, 100)),
    });

    return subs.map((s) => ({
      ...(s as any).channel,
      owner: sanitizeUser((s as any).channel.owner),
      subscribersCount: (s as any).channel._count.channelSubscriptions,
      videosCount: (s as any).channel._count.videos,
    }));
  }
}

export const channelService = new ChannelService();
