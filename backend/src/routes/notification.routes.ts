import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { requireSuperuser } from "../middleware/permissions.js";
import { asyncHandler } from "../utils/helpers.js";
import { notificationController } from "../controllers/notification.controller.js";
import { validate, adminNotificationSchema } from "../middleware/validation.js";

const router = Router();

/**
 * All notification routes require auth
 * Mounted at: /api/v1/notifications
 */

// GET /api/v1/notifications?page=1&limit=20&unreadOnly=true
router.get(
  "/",
  authenticate,
  asyncHandler(notificationController.getNotifications.bind(notificationController))
);

// GET /api/v1/notifications/unread-count
router.get(
  "/unread-count",
  authenticate,
  asyncHandler(notificationController.getUnreadCount.bind(notificationController))
);

// POST /api/v1/notifications/admin/send
router.post(
  "/admin/send",
  authenticate,
  requireSuperuser,
  validate(adminNotificationSchema),
  asyncHandler(notificationController.adminCreate.bind(notificationController))
);

// GET /api/v1/notifications/:id
router.get(
  "/:id",
  authenticate,
  asyncHandler(notificationController.getById.bind(notificationController))
);

// POST /api/v1/notifications/:id/read
router.post(
  "/:id/read",
  authenticate,
  asyncHandler(notificationController.markAsRead.bind(notificationController))
);

// POST /api/v1/notifications/read-all
router.post(
  "/read-all",
  authenticate,
  asyncHandler(notificationController.markAllAsRead.bind(notificationController))
);

// DELETE /api/v1/notifications/:id
router.delete(
  "/:id",
  authenticate,
  asyncHandler(notificationController.delete.bind(notificationController))
);

// DELETE /api/v1/notifications/all
router.delete(
  "/all",
  authenticate,
  asyncHandler(notificationController.clearAll.bind(notificationController))
);

export default router;
