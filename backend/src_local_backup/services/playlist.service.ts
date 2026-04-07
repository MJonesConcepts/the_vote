import prisma from "../config/database.js";
import { AppError } from "../utils/helpers.js";

export class PlaylistService {
  async create(userId: string, data: { title: string; description?: string; isPublic?: boolean }) {
    const title = data.title?.trim();
    if (!title) throw new AppError("Title is required", 400);

    const playlist = await prisma.playlist.create({
      data: {
        ownerId: userId,
        title,
        description: data.description?.trim() || null,
        isPublic: data.isPublic ?? false,
      },
    });

    return playlist;
  }

  async listMine(userId: string) {
    const playlists = await prisma.playlist.findMany({
      where: { ownerId: userId },
      include: {
        items: {
          orderBy: { order: "asc" },
          take: 1,
          include: { video: true },
        },
        owner: true,
        _count: { select: { items: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    return playlists.map((p) => ({
      ...p,
      itemsCount: p._count?.items ?? 0,
      coverVideo: p.items?.[0]?.video ?? null,
    }));
  }

  async listPublic() {
    const playlists = await prisma.playlist.findMany({
      where: { isPublic: true },
      include: {
        items: {
          orderBy: { order: "asc" },
          take: 1,
          include: { video: true },
        },
        owner: true,
        _count: { select: { items: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    return playlists.map((p) => ({
      ...p,
      itemsCount: p._count?.items ?? 0,
      coverVideo: p.items?.[0]?.video ?? null,
    }));
  }

  async getById(playlistId: string, userId?: string) {
    const playlist = await prisma.playlist.findUnique({
      where: { id: playlistId },
      include: {
        owner: true,
        items: {
          orderBy: { order: "asc" },
          include: { video: true },
        },
        _count: { select: { items: true } },
      },
    });

    if (!playlist) throw new AppError("Playlist not found", 404);
    if (!playlist.isPublic && playlist.ownerId !== userId) {
      throw new AppError("Not authorized", 403);
    }

    return {
      ...playlist,
      itemsCount: playlist._count?.items ?? 0,
    };
  }

  async update(userId: string, playlistId: string, data: { title?: string; description?: string; isPublic?: boolean }) {
    const playlist = await prisma.playlist.findUnique({ where: { id: playlistId } });
    if (!playlist) throw new AppError("Playlist not found", 404);
    if (playlist.ownerId !== userId) throw new AppError("Not authorized", 403);

    const updated = await prisma.playlist.update({
      where: { id: playlistId },
      data: {
        title: data.title?.trim() || playlist.title,
        description: typeof data.description === "string" ? data.description.trim() : playlist.description,
        isPublic: typeof data.isPublic === "boolean" ? data.isPublic : playlist.isPublic,
      },
    });

    return updated;
  }

  async remove(userId: string, playlistId: string) {
    const playlist = await prisma.playlist.findUnique({ where: { id: playlistId } });
    if (!playlist) throw new AppError("Playlist not found", 404);
    if (playlist.ownerId !== userId) throw new AppError("Not authorized", 403);

    await prisma.playlist.delete({ where: { id: playlistId } });
    return { deleted: true };
  }

  async addItem(userId: string, playlistId: string, videoId: string) {
    const playlist = await prisma.playlist.findUnique({ where: { id: playlistId } });
    if (!playlist) throw new AppError("Playlist not found", 404);
    if (playlist.ownerId !== userId) throw new AppError("Not authorized", 403);

    const video = await prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new AppError("Video not found", 404);

    const existing = await prisma.playlistItem.findFirst({ where: { playlistId, videoId } });
    if (existing) throw new AppError("Video already in playlist", 400);

    const maxOrder = await prisma.playlistItem.findFirst({
      where: { playlistId },
      orderBy: { order: "desc" },
      select: { order: true },
    });
    const nextOrder = (maxOrder?.order ?? -1) + 1;

    const item = await prisma.playlistItem.create({
      data: { playlistId, videoId, order: nextOrder },
      include: { video: true },
    });

    return item;
  }

  async removeItem(userId: string, itemId: string) {
    const item = await prisma.playlistItem.findUnique({
      where: { id: itemId },
      include: { playlist: true },
    });
    if (!item) throw new AppError("Playlist item not found", 404);
    if (item.playlist.ownerId !== userId) throw new AppError("Not authorized", 403);

    await prisma.playlistItem.delete({ where: { id: itemId } });
    return { deleted: true };
  }

  async reorderItems(userId: string, playlistId: string, itemIds: string[]) {
    const playlist = await prisma.playlist.findUnique({ where: { id: playlistId } });
    if (!playlist) throw new AppError("Playlist not found", 404);
    if (playlist.ownerId !== userId) throw new AppError("Not authorized", 403);

    const items = await prisma.playlistItem.findMany({ where: { playlistId } });
    const existingIds = new Set(items.map((i) => i.id));
    const uniqueIds = Array.from(new Set(itemIds));
    if (uniqueIds.length !== items.length) throw new AppError("Invalid item list", 400);
    for (const id of uniqueIds) {
      if (!existingIds.has(id)) throw new AppError("Invalid item list", 400);
    }

    await prisma.$transaction(
      uniqueIds.map((id, index) =>
        prisma.playlistItem.update({
          where: { id },
          data: { order: index },
        })
      )
    );

    return { reordered: true };
  }
}

export const playlistService = new PlaylistService();
