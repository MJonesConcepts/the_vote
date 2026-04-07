import { Request, Response, NextFunction } from "express";
import { notificationService } from "../services/notification.service.js";
import { ApiResponse } from "../utils/helpers.js";
import prisma from "../config/database.js";

export class NotificationController {
  /**
   * Get notifications feed
   * GET /api/v1/notifications?page=&limit=&unreadOnly=
   */
  async getNotifications(req: Request, res: Response, next: NextFunction): Promise<void> {
    
    try {
      const { page, limit, unreadOnly } = req.query;

      const result = await notificationService.getNotifications(
        req.user!.userId,
        page ? Number(page) : 1,
        limit ? Number(limit) : 20,
        unreadOnly === "true"
      );

      res.json({
        ...ApiResponse.paginated(result.data, result.pagination),
        unreadCount: result.unreadCount,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get a single notification by id (DETAILS PAGE)
   * GET /api/v1/notifications/:id
   */
  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const n = await notificationService.getById(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(n));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get unread count
   * GET /api/v1/notifications/unread-count
   */
  async getUnreadCount(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const count = await notificationService.getUnreadCount(req.user!.userId);
      res.json(ApiResponse.success({ count }));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Mark notification as read
   * POST /api/v1/notifications/:id/read
   */
  async markAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await notificationService.markAsRead(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, "Marked as read"));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Mark all notifications as read
   * POST /api/v1/notifications/read-all
   */
  async markAllAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await notificationService.markAllAsRead(req.user!.userId);
      res.json(ApiResponse.success(null, "All notifications marked as read"));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete a notification
   * DELETE /api/v1/notifications/:id
   */
  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await notificationService.delete(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, "Notification deleted"));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Clear all notifications
   * DELETE /api/v1/notifications/all
   */
  async clearAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await notificationService.clearAll(req.user!.userId);
      res.json(ApiResponse.success(null, "All notifications cleared"));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: create notification(s)
   * POST /api/v1/notifications/admin/send
   */
  async adminCreate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { receiverId, receiverIds, broadcast, type, title, body, data } = req.body || {};
      let targets: string[] = [];

      if (broadcast) {
        const users = await prisma.user.findMany({ select: { id: true } });
        targets = users.map((u) => u.id);
      } else if (Array.isArray(receiverIds) && receiverIds.length > 0) {
        targets = receiverIds;
      } else if (receiverId) {
        targets = [receiverId];
      }

      if (targets.length === 0) {
        res.status(400).json(ApiResponse.error("No recipients provided"));
        return;
      }

      await Promise.all(
        targets.map((id) =>
          notificationService.createAndSend(
            id,
            type || "SYSTEM",
            title,
            body,
            req.user!.userId,
            data
          )
        )
      );

      res.json(ApiResponse.success({ sent: targets.length }, "Notification sent"));
    } catch (error) {
      next(error);
    }
  }
}

export const notificationController = new NotificationController();
