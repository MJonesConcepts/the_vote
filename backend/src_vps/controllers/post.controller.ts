import { Request, Response, NextFunction } from 'express';
import { postService } from '../services/post.service.js';
import { commentService } from '../services/comment.service.js';
import { ApiResponse } from '../utils/helpers.js';

export class PostController {
  /**
   * Create a new post
   * POST /api/v1/posts
   */
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const post = await postService.create(req.user!.userId, req.body);
      res.status(201).json(ApiResponse.success(post, 'Post created'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get post by ID
   * GET /api/v1/posts/:id
   */
  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const post = await postService.getById(req.params.id, req.user?.userId);
      res.json(ApiResponse.success(post));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get posts by user
   * GET /api/v1/posts/user/:userId
   */
  async getUserPosts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await postService.getUserPosts(
        req.params.userId,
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
   * Update a post
   * PATCH /api/v1/posts/:id
   */
  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const post = await postService.update(req.params.id, req.user!.userId, req.body);
      res.json(ApiResponse.success(post, 'Post updated'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete a post
   * DELETE /api/v1/posts/:id
   */
  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await postService.delete(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, 'Post deleted'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Yay (like) a post
   * POST /api/v1/posts/:id/yay
   */
  async yay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await postService.yay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, 'Yayed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Remove yay from post
   * DELETE /api/v1/posts/:id/yay
   */
  async removeYay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await postService.removeYay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, 'Yay removed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Nay (dislike) a post
   * POST /api/v1/posts/:id/nay
   */
  async nay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await postService.nay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, 'Nayed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Remove nay from post
   * DELETE /api/v1/posts/:id/nay
   */
  async removeNay(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await postService.removeNay(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(result, 'Nay removed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Bookmark a post
   * POST /api/v1/posts/:id/bookmark
   */
  async bookmark(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await postService.bookmark(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, 'Bookmarked'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Remove bookmark from post
   * DELETE /api/v1/posts/:id/bookmark
   */
  async removeBookmark(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await postService.removeBookmark(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, 'Bookmark removed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Share a post
   * POST /api/v1/posts/:id/share
   */
  async share(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await postService.share(req.params.id, req.user!.userId, req.body.comment);
      res.json(ApiResponse.success(null, 'Shared'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get user's bookmarked posts
   * GET /api/v1/posts/bookmarks/list
   */
  async getBookmarks(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await postService.getBookmarks(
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
   * Create comment on post
   * POST /api/v1/posts/:id/comments
   */
  async createComment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const comment = await commentService.createOnPost(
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
   * Get post comments
   * GET /api/v1/posts/:id/comments
   */
  async getComments(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await commentService.getPostComments(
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

export const postController = new PostController();
