import { Router, Request, Response } from 'express';
import { storyService } from '../services/story.service.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { validate, createStorySchema } from '../middleware/validation.js';
import { ApiResponse, asyncHandler } from '../utils/helpers.js';

const router = Router();

// Create story
router.post(
  '/',
  authenticate,
  validate(createStorySchema),
  asyncHandler(async (req: Request, res: Response) => {
    const story = await storyService.create(req.user!.userId, req.body);
    res.status(201).json(ApiResponse.success(story, 'Story created'));
  })
);

// Get stories from following
router.get(
  '/feed',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const stories = await storyService.getFollowingStories(req.user!.userId);
    res.json(ApiResponse.success(stories));
  })
);

// Get user's stories
router.get(
  '/user/:userId',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const stories = await storyService.getUserStories(
      req.params.userId,
      req.user?.userId
    );
    res.json(ApiResponse.success(stories));
  })
);

// View story
router.post(
  '/:id/view',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await storyService.viewStory(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Story viewed'));
  })
);

// Get story viewers
router.get(
  '/:id/viewers',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const viewers = await storyService.getViewers(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(viewers));
  })
);

// Delete story
router.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await storyService.delete(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Story deleted'));
  })
);

export default router;
