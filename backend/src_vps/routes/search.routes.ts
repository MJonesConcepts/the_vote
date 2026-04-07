import { Router, Request, Response } from 'express';
import { searchService } from '../services/search.service.js';
import { optionalAuth } from '../middleware/auth.js';
import { ApiResponse, asyncHandler } from '../utils/helpers.js';

const router = Router();

// Global search
router.get(
  '/',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { q, type, page, limit } = req.query;
    const results = await searchService.search(
      String(q),
      (type as any) || 'all',
      req.user?.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.success(results));
  })
);

// Search users only
router.get(
  '/users',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { q, page, limit } = req.query;
    const result = await searchService.searchUsers(
      String(q),
      req.user?.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Autocomplete suggestions
router.get(
  '/autocomplete',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { q } = req.query;
    const suggestions = await searchService.getAutocompleteSuggestions(
      String(q),
      req.user?.userId
    );
    res.json(ApiResponse.success(suggestions));
  })
);

export default router;
