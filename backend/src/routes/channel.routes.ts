import { Router } from "express";
import { authenticate, optionalAuth } from "../middleware/auth.js";
import { blockSuperuserInteractions } from "../middleware/permissions.js";
import { validate, createChannelSchema } from "../middleware/validation.js";
import {
  createChannel,
  listMyChannels,
  listMySubscriptions,
  getChannelById,
  getChannelVideos,
  subscribeChannel,
  unsubscribeChannel,
  yayChannel,
  removeYayChannel,
  nayChannel,
  removeNayChannel,
} from "../controllers/channel.controller.js";
import {
  channelAvatarUpload,
  uploadChannelAvatar,
} from "../controllers/floorMedia.controller.js";

const router = Router();

// Media
router.post("/avatar", authenticate, channelAvatarUpload, uploadChannelAvatar);

// Channels
router.post("/", authenticate, validate(createChannelSchema), createChannel);
router.get("/my", authenticate, listMyChannels);
router.get("/subscriptions", authenticate, listMySubscriptions);
router.get("/:id", optionalAuth, getChannelById);
router.get("/:id/videos", optionalAuth, getChannelVideos);

// Subscriptions
router.post("/:id/subscribe", authenticate, subscribeChannel);
router.delete("/:id/subscribe", authenticate, unsubscribeChannel);
router.post("/:id/yay", authenticate, blockSuperuserInteractions, yayChannel);
router.delete("/:id/yay", authenticate, blockSuperuserInteractions, removeYayChannel);
router.post("/:id/nay", authenticate, blockSuperuserInteractions, nayChannel);
router.delete("/:id/nay", authenticate, blockSuperuserInteractions, removeNayChannel);

export default router;
