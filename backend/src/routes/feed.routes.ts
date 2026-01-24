import { Router, Request, Response } from 'express';
import { feedService } from '../services/feed.service.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { ApiResponse, asyncHandler } from '../utils/helpers.js';

const router = Router();

// Get home feed
router.get(
  '/home',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await feedService.getHomeFeed(
      req.user!.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Get explore/discover feed (FINITE pagination)
router.get(
  '/associates',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { limit } = req.query;
    const result = await feedService.getAssociatesFeed(
      req.user!.userId,
      Number(limit) || 3
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Get explore/discover feed (FINITE pagination)
router.get(
  '/explore',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await feedService.getExploreFeed(
      req.user?.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// ✅ NEW: Infinite explore feed (cursor-based)
router.get(
  '/explore/infinite',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { cursor, limit } = req.query;

    const result = await feedService.getExploreInfinite(
      req.user?.userId,
      typeof cursor === 'string' ? cursor : undefined,
      Number(limit) || 10
    );

    // returns { data, cursor, hasMore }
    res.json(ApiResponse.success(result));
  })
);

// ✅ NEW: Category feed
router.get(
  '/category/:category',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;

    const result = await feedService.getCategoryFeed(
      req.params.category,
      req.user?.userId,
      Number(page),
      Number(limit)
    );

    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// ✅ NEW: Trending hashtags
router.get(
  '/trending/hashtags',
  asyncHandler(async (req: Request, res: Response) => {
    const { limit } = req.query;
    const hashtags = await feedService.getTrendingHashtags(Number(limit) || 10);
    res.json(ApiResponse.success(hashtags));
  })
);

// Get hashtag feed
router.get(
  '/hashtag/:tag',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await feedService.getHashtagFeed(
      req.params.tag,
      req.user?.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

export default router;
