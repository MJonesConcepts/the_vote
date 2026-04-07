import prisma from "../config/database.js";
import { AppError, isSuperuser } from "../utils/helpers.js";
import { notificationService } from "./notification.service.js";

type CreateAdPostPayload = {
  title?: string;
  content: string;
  mediaUrls?: string[];
  mediaTypes?: string[];
  linkUrl?: string;
  visibility?: "PUBLIC" | "ASSOCIATES" | "PRIVATE" | "FOLLOWERS_ONLY" | "ASSOCIATES_ONLY";
  isAnonymous?: boolean;
};

export class AdPostService {
  async create(userId: string, data: CreateAdPostPayload) {
    if (!data.content?.trim()) throw new AppError("Content is required", 400);
    const adPost = await prisma.adPost.create({
      data: {
        authorId: userId,
        title: data.title?.trim() || null,
        content: data.content,
        mediaUrls: data.mediaUrls || [],
        mediaTypes: data.mediaTypes || [],
        linkUrl: data.linkUrl?.trim() || null,
        visibility: (data.visibility as any) || "PUBLIC",
        isAnonymous: data.isAnonymous || false,
        status: "PENDING",
      },
    });
    const superusers = await prisma.user.findMany({
      where: { role: "SUPERUSER" as any },
      select: { id: true },
    });
    await Promise.all(
      superusers.map((su) =>
        notificationService.createAndSend(
          su.id,
          "AD_ACTIVATION_REQUEST",
          "Ad activation request",
          "A new ad is pending approval.",
          userId,
          {
            adPostId: adPost.id,
            status: "PENDING",
            title: adPost.title ?? "Untitled Ad",
            creatorId: userId,
          }
        )
      )
    );
    return adPost;
  }

  async listMine(userId: string) {
    return prisma.adPost.findMany({
      where: { authorId: userId },
      orderBy: { createdAt: "desc" },
    });
  }

  async listApproved(page: number = 1, limit: number = 20) {
    const skip = Math.max(0, (page - 1) * limit);
    const take = Math.max(1, Math.min(limit, 50));
    const [items, total] = await Promise.all([
      prisma.adPost.findMany({
        where: { status: "APPROVED", visibility: "PUBLIC" as any },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.adPost.count({ where: { status: "APPROVED", visibility: "PUBLIC" as any } }),
    ]);
    return { items, total };
  }

  async getById(id: string) {
    const ad = await prisma.adPost.findUnique({ where: { id } });
    if (!ad) throw new AppError("Ad post not found", 404);
    return ad;
  }

  async approve(id: string, approverId: string) {
    const approver = await prisma.user.findUnique({ where: { id: approverId }, select: { role: true } });
    if (!approver || !isSuperuser(approver)) throw new AppError("Not authorized", 403);
    const updated = await prisma.adPost.update({
      where: { id },
      data: {
        status: "APPROVED",
        approvedById: approverId,
        approvedAt: new Date(),
      },
    });
    await notificationService.createAndSend(
      updated.authorId,
      "AD_APPROVED",
      "Ad approved",
      "Your ad has been approved and is now active.",
      approverId,
      { adPostId: updated.id, status: "APPROVED", title: updated.title ?? "Untitled Ad" }
    );
    return updated;
  }

  async reject(id: string, approverId: string) {
    const approver = await prisma.user.findUnique({ where: { id: approverId }, select: { role: true } });
    if (!approver || !isSuperuser(approver)) throw new AppError("Not authorized", 403);
    const updated = await prisma.adPost.update({
      where: { id },
      data: {
        status: "REJECTED",
        approvedById: approverId,
        approvedAt: new Date(),
      },
    });
    await notificationService.createAndSend(
      updated.authorId,
      "AD_REJECTED",
      "Ad rejected",
      "Ad rejected based on policy outlined in terms and conditions.",
      approverId,
      { adPostId: updated.id, status: "REJECTED", title: updated.title ?? "Untitled Ad" }
    );
    return updated;
  }

  async recordEvent(id: string, type: "VIEW" | "CLICK", userId?: string | null) {
    const ad = await prisma.adPost.findUnique({ where: { id } });
    if (!ad) throw new AppError("Ad post not found", 404);
    await prisma.adPostEvent.create({
      data: { adPostId: id, type, userId: userId || null },
    });
    if (type === "VIEW") {
      await prisma.adPost.update({ where: { id }, data: { viewCount: { increment: 1 } } });
    } else {
      await prisma.adPost.update({ where: { id }, data: { clickCount: { increment: 1 } } });
    }
    return { ok: true };
  }

  async update(id: string, userId: string, data: CreateAdPostPayload) {
    const existing = await prisma.adPost.findUnique({ where: { id } });
    if (!existing) throw new AppError("Ad post not found", 404);
    if (existing.authorId !== userId) throw new AppError("Not authorized", 403);

    const updated = await prisma.adPost.update({
      where: { id },
      data: {
        title: data.title?.trim() || null,
        content: data.content ?? existing.content,
        mediaUrls: data.mediaUrls ?? [],
        mediaTypes: data.mediaTypes ?? [],
        linkUrl: data.linkUrl?.trim() || null,
        visibility: (data.visibility as any) || existing.visibility,
        isAnonymous: data.isAnonymous ?? existing.isAnonymous,
        status: "PENDING",
        approvedById: null,
        approvedAt: null,
      },
    });

    const superusers = await prisma.user.findMany({
      where: { role: "SUPERUSER" as any },
      select: { id: true },
    });
    await Promise.all(
      superusers.map((su) =>
        notificationService.createAndSend(
          su.id,
          "AD_ACTIVATION_REQUEST",
          "Ad activation request",
          "An ad was edited and is pending approval.",
          userId,
          {
            adPostId: updated.id,
            status: "PENDING",
            title: updated.title ?? "Untitled Ad",
            creatorId: userId,
          }
        )
      )
    );

    return updated;
  }

  async analytics(userId: string, days: number = 30) {
    const since = new Date(Date.now() - Math.max(1, days) * 24 * 60 * 60 * 1000);
    const ads = await prisma.adPost.findMany({
      where: { authorId: userId },
      orderBy: { createdAt: "desc" },
    });
    const adIds = ads.map((a) => a.id);
    const events = await prisma.adPostEvent.findMany({
      where: { adPostId: { in: adIds }, createdAt: { gte: since } },
      select: { adPostId: true, type: true, createdAt: true },
    });

    const totals = ads.reduce(
      (acc, ad) => {
        acc.views += ad.viewCount;
        acc.clicks += ad.clickCount;
        return acc;
      },
      { views: 0, clicks: 0 }
    );

    const byDay: Record<string, { views: number; clicks: number }> = {};
    events.forEach((e) => {
      const day = new Date(e.createdAt);
      const key = day.toISOString().slice(0, 10);
      if (!byDay[key]) byDay[key] = { views: 0, clicks: 0 };
      if (e.type === "VIEW") byDay[key].views += 1;
      if (e.type === "CLICK") byDay[key].clicks += 1;
    });

    return {
      totals,
      ads,
      daily: Object.entries(byDay)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([date, stats]) => ({ date, ...stats })),
    };
  }

  async listAllForAdmin() {
    return prisma.adPost.findMany({
      include: { author: true },
      orderBy: { createdAt: "desc" },
    });
  }
}

export const adPostService = new AdPostService();
