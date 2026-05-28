import { Router } from "express";
import { communityController } from "../controllers/community.controller.js";
import { authenticate, optionalAuth } from "../middleware/auth.js";
import { upload } from "../controllers/avatar.controller.js";

const router = Router();

// Discovery
router.get("/",           optionalAuth, communityController.list);
router.get("/my",         authenticate,         communityController.getMine);
router.get("/:id",        optionalAuth, communityController.getById);

// CRUD
router.post("/",          authenticate, communityController.create);
router.patch("/:id",      authenticate, communityController.update);
router.post("/:id/cover",   authenticate, upload.single('coverImage'), communityController.uploadCover);
router.post("/:id/invite", authenticate, communityController.inviteUsers);
router.delete("/:id",     authenticate, communityController.deleteCommunity);

// Membership
router.post("/:id/join",  authenticate, communityController.join);
router.delete("/:id/join",authenticate, communityController.leave);
router.get("/:id/members",authenticate, communityController.getMembers);
router.patch("/:id/members/:userId/role", authenticate, communityController.updateMemberRole);
router.patch("/:id/members/:userId/status", authenticate, communityController.updateMemberStatus);
router.patch("/:id/primer-superuser", authenticate, communityController.updatePrimerSuperuser);
router.delete("/:id/members/:userId",     authenticate, communityController.removeMember);

// Discussion (Posts)
router.get("/:id/posts",  authenticate, communityController.getPosts);
router.post("/:id/posts", authenticate, communityController.createPost);

// Vote System (Primers)
router.get("/:id/primers",                      authenticate, communityController.getPrimers);
router.post("/:id/primers",                     authenticate, communityController.createPrimer);

// Vote System (Drafts)
router.get("/:id/drafts",                      authenticate, communityController.getDrafts);
router.post("/:id/drafts",                     authenticate, communityController.createDraft);
router.post("/:id/drafts/:draftId/promote",    authenticate, communityController.promoteDraft);

// Vote System (Propositions)
router.get("/:id/propositions", authenticate, communityController.getPropositions);

export default router;
