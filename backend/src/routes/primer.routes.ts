import { Router, Request, Response } from "express";
import { primerService } from "../services/primer.service.js";
import { commentService } from "../services/comment.service.js";
import { authenticate, optionalAuth } from "../middleware/auth.js";
import { blockSuperuserInteractions } from "../middleware/permissions.js";
import { validate, createPrimerSchema, createCommentSchema } from "../middleware/validation.js";
import { ApiResponse, asyncHandler } from "../utils/helpers.js";

const router = Router();

/**
 * CREATE
 * POST /api/v1/primers
 */
router.post(
  "/",
  authenticate,
  validate(createPrimerSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const primer = await primerService.create(req.user!.userId, req.body);
    res.status(201).json(ApiResponse.success(primer, "Primer created"));
  })
);

router.patch(
  "/:id",
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const primer = await primerService.update(req.params.id, req.user!.userId, req.body);
    res.json(ApiResponse.success(primer, "Primer updated"));
  })
);

router.post(
  "/:id/archive",
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const primer = await primerService.archive(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(primer, "Primer archived"));
  })
);

router.delete(
  "/:id",
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await primerService.delete(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, "Primer deleted"));
  })
);

/**
 * FEED
 * GET /api/v1/primers?page=&limit=&category=
 */
router.get(
  "/",
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, category } = req.query;

    const result = await primerService.getFeed(
      req.user?.userId,
      page ? Number(page) : undefined,
      limit ? Number(limit) : undefined,
      typeof category === "string" && category.trim() ? category : undefined
    );

    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

/**
 * USER PRIMERS
 * GET /api/v1/primers/user/:id?page=&limit=
 */
router.get(
  "/user/:id",
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await primerService.getByUser(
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
 * POST /api/v1/primers/:id/comments
 * GET  /api/v1/primers/:id/comments
 */
router.post(
  "/:id/comments",
  authenticate,
  validate(createCommentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const comment = await commentService.createOnPrimer(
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

    const result = await commentService.getPrimerComments(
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
 * POST   /api/v1/primers/:id/yay
 * DELETE /api/v1/primers/:id/yay
 * POST   /api/v1/primers/:id/nay
 * DELETE /api/v1/primers/:id/nay
 */
router.post(
  "/:id/yay",
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await primerService.yay(req.params.id, req.user!.userId);

    // Frontend expects: response.data.converted + response.data.propositionId
    res.json(ApiResponse.success(result, result.converted ? "Yayed - Proposition created" : "Yayed"));
  })
);

router.delete(
  "/:id/yay",
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await primerService.removeYay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, "Yay removed"));
  })
);

router.post(
  "/:id/nay",
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await primerService.nay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, "Nayed"));
  })
);

router.delete(
  "/:id/nay",
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await primerService.removeNay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, "Nay removed"));
  })
);

/**
 * CONVERT TO PROPOSITION
 * POST /api/v1/primers/:id/convert
 */
router.post(
  "/:id/convert",
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await primerService.convertToProposition(req.params.id);
    res.json(ApiResponse.success(result, "Primer converted to proposition"));
  })
);

/**
 * GET BY ID (put last so it never swallows other routes)
 * GET /api/v1/primers/:id
 */
router.get(
  "/:id",
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const primer = await primerService.getById(req.params.id, req.user?.userId);
    res.json(ApiResponse.success(primer, "Primer fetched"));
  })
);

export default router;
