import { Request, Response, NextFunction } from "express";
import { primerService } from "../services/primer.service.js";
import { commentService } from "../services/comment.service.js";
import { ApiResponse } from "../utils/helpers.js";

export class PrimerController {
  /**
   * Create a new primer
   * POST /api/v1/primers
   */
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const primer = await primerService.create(req.user!.userId, req.body);
      res.status(201).json(ApiResponse.success(primer, "Primer created"));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get primer by ID
   * GET /api/v1/primers/:id
   */
  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const primer = await primerService.getById(req.params.id, req.user?.userId);
      res.json(ApiResponse.success(primer, "Primer fetched"));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get primers feed
   * GET /api/v1/primers
   */
  async getFeed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit, category } = req.query;

      const result = await primerService.getFeed(
        req.user?.userId,
        Number(page),
        Number(limit),
        category ? String(category) : undefined
      );

      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Yay a primer
   * POST /api/v1/primers/:id/yay
   */
  async yay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await primerService.yay(req.params.id, req.user!.userId);

      // result shape: { yayCount, converted, propositionId? }
      // Frontend expects: response.data.converted + response.data.propositionId
      res.json(
        ApiResponse.success(
          result,
          result.converted ? "Yayed - Proposition created" : "Yayed"
        )
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Remove yay
   * DELETE /api/v1/primers/:id/yay
   */
  async removeYay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await primerService.removeYay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, "Yay removed"));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Nay a primer
   * POST /api/v1/primers/:id/nay
   */
  async nay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await primerService.nay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, "Nayed"));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Remove nay
   * DELETE /api/v1/primers/:id/nay
   */
  async removeNay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await primerService.removeNay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, "Nay removed"));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Create comment on primer
   * POST /api/v1/primers/:id/comments
   */
  async createComment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const comment = await commentService.createOnPrimer(
        req.params.id,
        req.user!.userId,
        req.body
      );
      res.status(201).json(ApiResponse.success(comment, "Comment created"));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get primer comments
   * GET /api/v1/primers/:id/comments
   */
  async getComments(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await commentService.getPrimerComments(
        req.params.id,
        req.user?.userId,
        Number(page),
        Number(limit)
      );
      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (error) {
      next(error);
    }
  }
}

export const primerController = new PrimerController();
