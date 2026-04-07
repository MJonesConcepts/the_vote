import { Router } from "express";
import { authenticate, optionalAuth } from "../middleware/auth.js";
import { blockSuperuserInteractions } from "../middleware/permissions.js";
import { validate, createVideoSchema, createCommentSchema, updateVideoSchema } from "../middleware/validation.js";
import {
  createVideo,
  listVideos,
  listFavoriteVideos,
  getVideoById,
  viewVideo,
  yayVideo,
  removeYayVideo,
  nayVideo,
  removeNayVideo,
  favoriteVideo,
  removeFavoriteVideo,
  updateVideo,
} from "../controllers/video.controller.js";
import { videoUpload, thumbnailUpload, uploadVideoMedia, uploadVideoThumbnail } from "../controllers/floorMedia.controller.js";
import { commentService } from "../services/comment.service.js";
import { ApiResponse } from "../utils/helpers.js";

const router = Router();

// Media
router.post("/media", authenticate, videoUpload, uploadVideoMedia);
router.post("/thumbnail", authenticate, thumbnailUpload, uploadVideoThumbnail);

// Videos
router.get("/favorites", authenticate, listFavoriteVideos);
router.post("/", authenticate, validate(createVideoSchema), createVideo);
router.get("/", optionalAuth, listVideos);
router.get("/:id", optionalAuth, getVideoById);
router.patch("/:id", authenticate, validate(updateVideoSchema), updateVideo);
router.post("/:id/view", optionalAuth, viewVideo);
router.post("/:id/yay", authenticate, blockSuperuserInteractions, yayVideo);
router.delete("/:id/yay", authenticate, blockSuperuserInteractions, removeYayVideo);
router.post("/:id/nay", authenticate, blockSuperuserInteractions, nayVideo);
router.delete("/:id/nay", authenticate, blockSuperuserInteractions, removeNayVideo);
router.post("/:id/favorite", authenticate, favoriteVideo);
router.delete("/:id/favorite", authenticate, removeFavoriteVideo);

// Comments
router.post(
  "/:id/comments",
  authenticate,
  validate(createCommentSchema),
  async (req, res) => {
    const comment = await commentService.createOnVideo(req.params.id, req.user!.userId, req.body);
    res.status(201).json(ApiResponse.success(comment, "Comment created"));
  }
);

router.get("/:id/comments", optionalAuth, async (req, res) => {
  const { page, limit } = req.query;
  const result = await commentService.getVideoComments(
    req.params.id,
    req.user?.userId,
    Number(page),
    Number(limit)
  );
  res.json(ApiResponse.paginated(result.data, result.pagination));
});

export default router;
