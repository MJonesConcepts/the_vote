import { Request, Response, NextFunction } from 'express';
import { searchService } from '../services/search.service.js';
import { ApiResponse } from '../utils/helpers.js';

export class SearchController {
  /**
   * Global search
   * GET /api/v1/search?q=query&type=all
   */
  async search(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { q, type, page, limit } = req.query;
      const results = await searchService.search(
        String(q),
        (type as any) || 'all',
        req.user?.userId,
        Number(page),
        Number(limit)
      );
      res.json(ApiResponse.success(results));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Search users
   * GET /api/v1/search/users?q=query
   */
  async searchUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { q, page, limit } = req.query;
      const result = await searchService.searchUsers(
        String(q),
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
   * Get autocomplete suggestions
   * GET /api/v1/search/autocomplete?q=query
   */
  async autocomplete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { q } = req.query;
      const suggestions = await searchService.getAutocompleteSuggestions(
        String(q),
        req.user?.userId
      );
      res.json(ApiResponse.success(suggestions));
    } catch (error) {
      next(error);
    }
  }
}

export const searchController = new SearchController();
