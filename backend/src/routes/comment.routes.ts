import { Router, Request, Response } from 'express';
import { commentService } from '../services/comment.service.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { blockSuperuserInteractions } from '../middleware/permissions.js';
import { ApiResponse, asyncHandler } from '../utils/helpers.js';

const router = Router();

// Get comment replies
router.get(
  '/:id/replies',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await commentService.getReplies(
      req.params.id,
      req.user?.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Delete comment
router.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await commentService.delete(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Comment deleted'));
  })
);

// Yay comment
router.post(
  '/:id/yay',
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await commentService.yay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Yayed'));
  })
);

// Remove yay
router.delete(
  '/:id/yay',
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await commentService.removeYay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Yay removed'));
  })
);

// Nay comment
router.post(
  '/:id/nay',
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await commentService.nay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Nayed'));
  })
);

// Remove nay
router.delete(
  '/:id/nay',
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await commentService.removeNay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Nay removed'));
  })
);

export default router;
