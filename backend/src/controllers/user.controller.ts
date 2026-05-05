import { Request, Response, NextFunction } from 'express';
import { userService } from '../services/user.service.js';
import { ApiResponse } from '../utils/helpers.js';

export class UserController {
  /**
   * Get user by ID
   * GET /api/v1/users/:id
   */
  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await userService.getById(req.params.id, req.user?.userId);
      res.json(ApiResponse.success(user));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get user by username
   * GET /api/v1/users/username/:username
   */
  async getByUsername(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await userService.getByUsername(req.params.username, req.user?.userId);
      res.json(ApiResponse.success(user));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update user profile
   * PATCH /api/v1/users/profile
   */
  async updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await userService.updateProfile(req.user!.userId, req.body);
      res.json(ApiResponse.success(user, 'Profile updated'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Follow a user
   * POST /api/v1/users/:id/follow
   */
  async follow(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await userService.follow(req.user!.userId, req.params.id);
      res.json(ApiResponse.success(null, 'Followed successfully'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Unfollow a user
   * DELETE /api/v1/users/:id/follow
   */
  async unfollow(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await userService.unfollow(req.user!.userId, req.params.id);
      res.json(ApiResponse.success(null, 'Unfollowed successfully'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get user's followers
   * GET /api/v1/users/:id/followers
   */
  async getFollowers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await userService.getFollowers(
        req.params.id,
        Number(page),
        Number(limit)
      );
      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get users that user is following
   * GET /api/v1/users/:id/following
   */
  async getFollowing(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await userService.getFollowing(
        req.params.id,
        Number(page),
        Number(limit)
      );
      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Send associate request
   * POST /api/v1/users/:id/associate
   */
  async sendAssociateRequest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await userService.sendAssociateRequest(req.user!.userId, req.params.id);
      res.json(ApiResponse.success(null, 'Associate request sent'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Accept associate request
   * POST /api/v1/users/associate/:requestId/accept
   */
  async acceptAssociateRequest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await userService.acceptAssociateRequest(req.user!.userId, req.params.requestId);
      res.json(ApiResponse.success(null, 'Associate request accepted'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Reject associate request
   * POST /api/v1/users/associate/:requestId/reject
   */
  async rejectAssociateRequest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await userService.rejectAssociateRequest(req.user!.userId, req.params.requestId);
      res.json(ApiResponse.success(null, 'Associate request rejected'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Remove an associate
   * DELETE /api/v1/users/:id/associate
   */
  async removeAssociate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await userService.removeAssociate(req.user!.userId, req.params.id);
      res.json(ApiResponse.success(null, 'Associate removed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get user's associates
   * GET /api/v1/users/:id/associates
   */
  async getAssociates(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await userService.getAssociates(
        req.params.id,
        Number(page),
        Number(limit)
      );
      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get pending associate requests
   * GET /api/v1/users/associate/pending
   */
  async getPendingRequests(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const requests = await userService.getPendingRequests(req.user!.userId);
      res.json(ApiResponse.success(requests));
    } catch (error) {
      next(error);
    }
  }

  async getSentPendingRequests(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const requests = await userService.getSentPendingRequests(req.user!.userId);
      res.json(ApiResponse.success(requests));
    } catch (error) { next(error); }
  }

  /**
   * Block a user
   * POST /api/v1/users/:id/block
   */
  async blockUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await userService.blockUser(req.user!.userId, req.params.id);
      res.json(ApiResponse.success(null, 'User blocked'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Unblock a user
   * DELETE /api/v1/users/:id/block
   */
  async unblockUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await userService.unblockUser(req.user!.userId, req.params.id);
      res.json(ApiResponse.success(null, 'User unblocked'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get blocked users list
   * GET /api/v1/users/blocked/list
   */
  async getBlockedUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const blocked = await userService.getBlockedUsers(req.user!.userId);
      res.json(ApiResponse.success(blocked));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get suggested users to follow
   * GET /api/v1/users/suggested/list
   */
  async getSuggestedUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { limit } = req.query;
      const suggestions = await userService.getSuggestedUsers(
        req.user!.userId,
        Number(limit) || 10
      );
      res.json(ApiResponse.success(suggestions));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Search users
   * GET /api/v1/users/search/query
   */
  async searchUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { q, page, limit } = req.query;
      const result = await userService.searchUsers(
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
}

export const userController = new UserController();
