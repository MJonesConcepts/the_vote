import { Request, Response, NextFunction } from 'express';
import { propositionService } from '../services/proposition.service.js';
import { commentService } from '../services/comment.service.js';
import { ApiResponse } from '../utils/helpers.js';

export class PropositionController {
  /**
   * Create a new proposition directly (not from primer)
   * POST /api/v1/propositions
   */
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const proposition = await propositionService.create(req.user!.userId, req.body);
      res.status(201).json(ApiResponse.success(proposition, 'Proposition created'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get proposition by ID
   * GET /api/v1/propositions/:id
   */
  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const proposition = await propositionService.getById(req.params.id, req.user?.userId);
      res.json(ApiResponse.success(proposition));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get propositions feed
   * GET /api/v1/propositions
   */
  async getFeed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit, category, status } = req.query;
      const result = await propositionService.getFeed(
        req.user?.userId,
        Number(page),
        Number(limit),
        category ? String(category) : undefined,
        status ? String(status) : undefined
      );
      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get active (voting) propositions
   * GET /api/v1/propositions/status/active
   */
  async getActive(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await propositionService.getActive(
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
   * Get closed propositions (results)
   * GET /api/v1/propositions/status/results
   */
  async getResults(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await propositionService.getResults(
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
   * Cast a vote on a proposition
   * POST /api/v1/propositions/:id/vote
   */
  async vote(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { optionId, isAnonymous, textResponse } = req.body;
      const result = await propositionService.vote(
        req.params.id,
        req.user!.userId,
        optionId,
        isAnonymous,
        textResponse
      );
      res.json(ApiResponse.success(result, 'Vote recorded'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Yay (like) a proposition
   * POST /api/v1/propositions/:id/yay
   */
  async yay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await propositionService.yay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, 'Yayed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Remove yay from proposition
   * DELETE /api/v1/propositions/:id/yay
   */
  async removeYay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await propositionService.removeYay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, 'Yay removed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Nay (dislike) a proposition
   * POST /api/v1/propositions/:id/nay
   */
  async nay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await propositionService.nay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, 'Nayed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Remove nay from proposition
   * DELETE /api/v1/propositions/:id/nay
   */
  async removeNay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await propositionService.removeNay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, 'Nay removed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Create comment on proposition
   * POST /api/v1/propositions/:id/comments
   */
  async createComment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const comment = await commentService.createOnProposition(
        req.params.id,
        req.user!.userId,
        req.body
      );
      res.status(201).json(ApiResponse.success(comment, 'Comment created'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get proposition comments
   * GET /api/v1/propositions/:id/comments
   */
  async getComments(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await commentService.getPropositionComments(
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

export const propositionController = new PropositionController();
