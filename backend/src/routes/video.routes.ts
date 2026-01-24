import { Router } from "express";
import { authenticate, optionalAuth } from "../middleware/auth.js";
import { validate, createVideoSchema } from "../middleware/validation.js";
import {
  createVideo,
  listVideos,
  getVideoById,
  viewVideo,
  yayVideo,
  removeYayVideo,
  nayVideo,
  removeNayVideo,
} from "../controllers/video.controller.js";
import { videoUpload, thumbnailUpload, uploadVideoMedia, uploadVideoThumbnail } from "../controllers/floorMedia.controller.js";

const router = Router();

// Media
router.post("/media", authenticate, videoUpload, uploadVideoMedia);
router.post("/thumbnail", authenticate, thumbnailUpload, uploadVideoThumbnail);

// Videos
router.post("/", authenticate, validate(createVideoSchema), createVideo);
router.get("/", optionalAuth, listVideos);
router.get("/:id", optionalAuth, getVideoById);
router.post("/:id/view", optionalAuth, viewVideo);
router.post("/:id/yay", authenticate, yayVideo);
router.delete("/:id/yay", authenticate, removeYayVideo);
router.post("/:id/nay", authenticate, nayVideo);
router.delete("/:id/nay", authenticate, removeNayVideo);

export default router;
