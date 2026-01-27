import prisma from "../config/database.js";
import { NotificationResponse } from "../types/index.js";
import { AppError, sanitizeUser, parsePagination, createPaginationMeta, sanitizeUserWithContext } from "../utils/helpers.js";
import { socketService } from "./socket.service.js";

function ensureRequestId(
  n: any,
  assocId?: string | null
) {
  const existingData = (n.data ?? {}) as any;

  // already has requestId
  if (existingData?.requestId) return n.data;

  // add if we found one
  if (assocId) {
    return { ...existingData, requestId: assocId };
  }

  return n.data;
}

export class NotificationService {
  /**
   * Backfill requestId for ASSOCIATE_REQUEST notifications that are missing it.
   * Returns the augmented data, and optionally persists it.
   */
  private async backfillAssociateRequestId(notification: any): Promise<any> {
    if (notification.type !== "ASSOCIATE_REQUEST") return notification.data;

    const dataObj = (notification.data ?? {}) as any;
    if (dataObj?.requestId) return notification.data;

    // Need both senderId and receiverId to find the pending associate row
    if (!notification.senderId || !notification.receiverId) return notification.data;

    const assoc = await prisma.associate.findFirst({
      where: {
        initiatorId: notification.senderId,
        receiverId: notification.receiverId,
        status: "PENDING",
      },
      select: { id: true },
    });

    if (!assoc?.id) return notification.data;

    const newData = { ...(dataObj ?? {}), requestId: assoc.id };

    // Optional but recommended: persist it so it’s fixed forever
    try {
      await prisma.notification.update({
        where: { id: notification.id },
        data: { data: newData },
      });
    } catch {
      // ignore write-back failures; response will still include requestId
    }

    return newData;
  }

  // Get user notifications
  async getNotifications(
    userId: string,
    page?: number,
    limit?: number,
    unreadOnly: boolean = false
  ) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const whereClause: any = { receiverId: userId };
    if (unreadOnly) whereClause.isRead = false;

    const [rows, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: whereClause,
        include: { sender: true },
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.notification.count({ where: whereClause }),
      prisma.notification.count({ where: { receiverId: userId, isRead: false } }),
    ]);

    // Backfill requestId for associate requests (in parallel)
    const withBackfills = await Promise.all(
      rows.map(async (n) => {
        const data = await this.backfillAssociateRequestId(n);
        return { ...n, data };
      })
    );

    const formatted: NotificationResponse[] = withBackfills.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      sender: n.sender ? sanitizeUserWithContext(n.sender, "standard") : null,
      data: n.data,
      isRead: n.isRead,
      createdAt: n.createdAt,
    }));

    return {
      data: formatted,
      unreadCount,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // Get a single notification by id (and format it the same way as feed)
  async getById(id: string, userId: string): Promise<NotificationResponse> {
    const n = await prisma.notification.findFirst({
      where: { id, receiverId: userId },
      include: { sender: true },
    });

    if (!n) throw new AppError("Notification not found", 404);

    const data = await this.backfillAssociateRequestId(n);

    return {
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      sender: n.sender ? sanitizeUserWithContext(n.sender, "standard") : null,
      data,
      isRead: n.isRead,
      createdAt: n.createdAt,
    };
  }

  // Mark notification as read
  async markAsRead(notificationId: string, userId: string): Promise<void> {
    await prisma.notification.updateMany({
      where: { id: notificationId, receiverId: userId },
      data: { isRead: true },
    });
  }

  // Mark all notifications as read
  async markAllAsRead(userId: string): Promise<void> {
    await prisma.notification.updateMany({
      where: { receiverId: userId, isRead: false },
      data: { isRead: true },
    });
  }

  // Delete notification
  async delete(notificationId: string, userId: string): Promise<void> {
    await prisma.notification.deleteMany({
      where: { id: notificationId, receiverId: userId },
    });
  }

  // Clear all notifications
  async clearAll(userId: string): Promise<void> {
    await prisma.notification.deleteMany({ where: { receiverId: userId } });
  }

  // Get unread count
  async getUnreadCount(userId: string): Promise<number> {
    return prisma.notification.count({
      where: { receiverId: userId, isRead: false },
    });
  }

  // Create and send notification
  async createAndSend(
    receiverId: string,
    type: string,
    title: string,
    body: string,
    senderId?: string,
    data?: any
  ): Promise<void> {
    const notification = await prisma.notification.create({
      data: {
        receiverId,
        senderId,
        type: type as any,
        title,
        body,
        data,
      },
      include: { sender: true },
    });

    const formatted: NotificationResponse = {
      id: notification.id,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      sender: notification.sender ? sanitizeUserWithContext(notification.sender, "standard") : null,
      data: notification.data,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
    };

    try {
      socketService.emitNotification(receiverId, formatted);
    } catch (error) {
      console.error("Socket emit error:", error);
    }
  }
}

export const notificationService = new NotificationService();
