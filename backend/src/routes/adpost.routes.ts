import { Router } from "express";
import { authenticate, optionalAuth } from "../middleware/auth.js";
import { requireSuperuser } from "../middleware/permissions.js";
import { validate, createAdPostSchema, idParamSchema, adPostEventSchema, adPostAnalyticsSchema, updateAdPostSchema } from "../middleware/validation.js";
import {
  createAdPost,
  listMyAdPosts,
  listApprovedAdPosts,
  getAdPostById,
  approveAdPost,
  rejectAdPost,
  recordAdPostEvent,
  getAdPostAnalytics,
  listAllAdPostsForAdmin,
  updateAdPost,
} from "../controllers/adpost.controller.js";

const router = Router();

// Create ad post (all users)
router.post("/", authenticate, validate(createAdPostSchema), createAdPost);

// List my ad posts
router.get("/mine", authenticate, listMyAdPosts);

// List approved ad posts (public)
router.get("/approved", optionalAuth, listApprovedAdPosts);

// Analytics for current user
router.get("/analytics/summary", authenticate, validate(adPostAnalyticsSchema), getAdPostAnalytics);

// Admin list (superuser)
router.get("/admin/all", authenticate, requireSuperuser, listAllAdPostsForAdmin);

// Get ad post by ID (public)
router.get("/:id", optionalAuth, validate(idParamSchema), getAdPostById);

// Approve/reject (superuser)
router.post("/:id/approve", authenticate, requireSuperuser, validate(idParamSchema), approveAdPost);
router.post("/:id/reject", authenticate, requireSuperuser, validate(idParamSchema), rejectAdPost);

// Record view/click
router.post("/:id/event", optionalAuth, validate(adPostEventSchema), recordAdPostEvent);

// Update ad post (author)
router.patch("/:id", authenticate, validate(updateAdPostSchema), updateAdPost);

export default router;
