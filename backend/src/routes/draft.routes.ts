import { Router, Request, Response } from "express";
import { draftService } from "../services/draft.service.js";
import { commentService } from "../services/comment.service.js";
import { authenticate, optionalAuth } from "../middleware/auth.js";
import { blockSuperuserInteractions } from "../middleware/permissions.js";
import { validate, createPrimerSchema, createCommentSchema } from "../middleware/validation.js";
import { ApiResponse, asyncHandler } from "../utils/helpers.js";

const router = Router();

/**
 * CREATE
 * POST /api/v1/drafts
 */
router.post(
  "/",
  authenticate,
  validate(createPrimerSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const draft = await draftService.create(req.user!.userId, req.body);
    res.status(201).json(ApiResponse.success(draft, "Draft created"));
  })
);

router.patch(
  "/:id",
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const draft = await draftService.update(req.params.id, req.user!.userId, req.body);
    res.json(ApiResponse.success(draft, "Draft updated"));
  })
);

router.post(
  "/:id/archive",
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const draft = await draftService.archive(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(draft, "Draft archived"));
  })
);

router.delete(
  "/:id",
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await draftService.delete(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, "Draft deleted"));
  })
);

/**
 * FEED
 * GET /api/v1/drafts?page=&limit=&category=
 */
router.get(
  "/",
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, category } = req.query;

    const result = await draftService.getFeed(
      req.user?.userId,
      page ? Number(page) : undefined,
      limit ? Number(limit) : undefined,
      typeof category === "string" && category.trim() ? category : undefined
    );

    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

/**
 * USER DRAFTS
 * GET /api/v1/drafts/user/:id?page=&limit=
 */
router.get(
  "/user/:id",
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await draftService.getByUser(
      req.params.id,
      req.user?.userId,
      page ? Number(page) : undefined,
      limit ? Number(limit) : undefined
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

/**
 * COMMENTS
 * POST /api/v1/drafts/:id/comments
 * GET  /api/v1/drafts/:id/comments
 */
router.post(
  "/:id/comments",
  authenticate,
  validate(createCommentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const comment = await commentService.createOnDraft(
      req.params.id,
      req.user!.userId,
      req.body
    );
    res.status(201).json(ApiResponse.success(comment, "Comment created"));
  })
);

router.get(
  "/:id/comments",
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;

    const result = await commentService.getDraftComments(
      req.params.id,
      req.user?.userId,
      page ? Number(page) : undefined,
      limit ? Number(limit) : undefined
    );

    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

/**
 * REACTIONS
 * POST   /api/v1/drafts/:id/yay
 * DELETE /api/v1/drafts/:id/yay
 * POST   /api/v1/drafts/:id/nay
 * DELETE /api/v1/drafts/:id/nay
 */
router.post(
  "/:id/yay",
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await draftService.yay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, result.converted ? "Yayed - Proposition created" : "Yayed"));
  })
);

router.delete(
  "/:id/yay",
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await draftService.removeYay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, "Yay removed"));
  })
);

router.post(
  "/:id/nay",
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await draftService.nay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, "Nayed"));
  })
);

router.delete(
  "/:id/nay",
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await draftService.removeNay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, "Nay removed"));
  })
);

/**
 * CONVERT TO PROPOSITION
 * POST /api/v1/drafts/:id/convert
 */
router.post(
  "/:id/convert",
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await draftService.convertToProposition(req.params.id);
    res.json(ApiResponse.success(result, "Draft converted to proposition"));
  })
);

/**
 * GET BY ID (last)
 * GET /api/v1/drafts/:id
 */
router.get(
  "/:id",
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const draft = await draftService.getById(req.params.id, req.user?.userId);
    res.json(ApiResponse.success(draft, "Draft fetched"));
  })
);

export default router;
