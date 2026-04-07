import { Request, Response, NextFunction } from 'express';
import { storyService } from '../services/story.service.js';
import { ApiResponse } from '../utils/helpers.js';

export class StoryController {
  /**
   * Create a new story
   * POST /api/v1/stories
   */
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const story = await storyService.create(req.user!.userId, req.body);
      res.status(201).json(ApiResponse.success(story, 'Story created'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get stories from followed users
   * GET /api/v1/stories/feed
   */
  async getFeed(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stories = await storyService.getFollowingStories(req.user!.userId);
      res.json(ApiResponse.success(stories));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get user's stories
   * GET /api/v1/stories/user/:userId
   */
  async getUserStories(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stories = await storyService.getUserStories(
        req.params.userId,
        req.user?.userId
      );
      res.json(ApiResponse.success(stories));
    } catch (error) {
      next(error);
    }
  }

  /**
   * View a story
   * POST /api/v1/stories/:id/view
   */
  async viewStory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await storyService.viewStory(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, 'Story viewed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get story viewers (only for story owner)
   * GET /api/v1/stories/:id/viewers
   */
  async getViewers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const viewers = await storyService.getViewers(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(viewers));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete a story
   * DELETE /api/v1/stories/:id
   */
  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await storyService.delete(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, 'Story deleted'));
    } catch (error) {
      next(error);
    }
  }
}

export const storyController = new StoryController();
