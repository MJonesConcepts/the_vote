import { Request, Response, NextFunction } from 'express';
import { feedService } from '../services/feed.service.js';
import { ApiResponse } from '../utils/helpers.js';

export class FeedController {
  /**
   * Get home feed (from followed users)
   * GET /api/v1/feed/home
   */
  async getHomeFeed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await feedService.getHomeFeed(
        req.user!.userId,
        Number(page),
        Number(limit)
      );
      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get explore/discover feed (trending content)
   * GET /api/v1/feed/explore
   */
  async getExploreFeed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await feedService.getExploreFeed(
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
   * Get feed by category
   * GET /api/v1/feed/category/:category
   */
  async getCategoryFeed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await feedService.getCategoryFeed(
        req.params.category,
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
   * Get content by hashtag
   * GET /api/v1/feed/hashtag/:tag
   */
  async getHashtagFeed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await feedService.getHashtagFeed(
        req.params.tag,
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
   * Get trending hashtags
   * GET /api/v1/feed/trending/hashtags
   */
  async getTrendingHashtags(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { limit } = req.query;
      const hashtags = await feedService.getTrendingHashtags(Number(limit) || 10);
      res.json(ApiResponse.success(hashtags));
    } catch (error) {
      next(error);
    }
  }
}

export const feedController = new FeedController();
