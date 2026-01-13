import { Request, Response, NextFunction } from 'express';
import { commentService } from '../services/comment.service.js';
import { ApiResponse } from '../utils/helpers.js';


export class CommentController {
  /**
   * Get replies to a comment
   * GET /api/v1/comments/:id/replies
   */
  async getReplies(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await commentService.getReplies(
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

  /**
   * Delete a comment
   * DELETE /api/v1/comments/:id
   */
  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await commentService.delete(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, 'Comment deleted'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Yay (like) a comment
   * POST /api/v1/comments/:id/yay
   */
  async yay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await commentService.yay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, 'Yayed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Remove yay from comment
   * DELETE /api/v1/comments/:id/yay
   */
  async removeYay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await commentService.removeYay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, 'Yay removed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Nay (dislike) a comment
   * POST /api/v1/comments/:id/nay
   */
  async nay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await commentService.nay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, 'Nayed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Remove nay from comment
   * DELETE /api/v1/comments/:id/nay
   */
  async removeNay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await commentService.removeNay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, 'Nay removed'));
    } catch (error) {
      next(error);
    }
  }
}

export const commentController = new CommentController();
