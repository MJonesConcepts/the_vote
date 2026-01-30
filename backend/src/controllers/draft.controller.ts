import { Request, Response } from "express";
import { ApiResponse, asyncHandler } from "../utils/helpers.js";
import { draftService } from "../services/draft.service.js";
import { commentService } from "../services/comment.service.js";

class DraftController {
  /**
   * Create a new draft
   * POST /api/v1/drafts
   */
  create = asyncHandler(async (req: Request, res: Response) => {
    const draft = await draftService.create(req.user!.userId, req.body);
    res.status(201).json(ApiResponse.success(draft, "Draft created"));
  });

  /**
   * Get draft by ID
   * GET /api/v1/drafts/:id
   */
  getById = asyncHandler(async (req: Request, res: Response) => {
    const draft = await draftService.getById(req.params.id, req.user?.userId);
    res.json(ApiResponse.success(draft, "Draft fetched"));
  });

  /**
   * Get drafts feed
   * GET /api/v1/drafts
   */
  getFeed = asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, category } = req.query;
    const result = await draftService.getFeed(
      req.user?.userId,
      Number(page),
      Number(limit),
      typeof category === "string" ? category : undefined
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  });

  /**
   * Yay a draft
   * POST /api/v1/drafts/:id/yay
   */
  yay = asyncHandler(async (req: Request, res: Response) => {
    const result = await draftService.yay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result));
  });

  /**
   * Remove yay
   * DELETE /api/v1/drafts/:id/yay
   */
  removeYay = asyncHandler(async (req: Request, res: Response) => {
    const result = await draftService.removeYay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result));
  });

  /**
   * Nay a draft
   * POST /api/v1/drafts/:id/nay
   */
  nay = asyncHandler(async (req: Request, res: Response) => {
    const result = await draftService.nay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result));
  });

  /**
   * Remove nay
   * DELETE /api/v1/drafts/:id/nay
   */
  removeNay = asyncHandler(async (req: Request, res: Response) => {
    const result = await draftService.removeNay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result));
  });

  /**
   * Create comment
   * POST /api/v1/drafts/:id/comments
   */
  createComment = asyncHandler(async (req: Request, res: Response) => {
    const comment = await commentService.createOnDraft(
      req.params.id,
      req.user!.userId,
      req.body
    );
    res.status(201).json(ApiResponse.success(comment));
  });

  /**
   * Get draft comments
   * GET /api/v1/drafts/:id/comments
   */
  getComments = asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await commentService.getDraftComments(
      req.params.id,
      req.user?.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  });
}

export const draftController = new DraftController();
