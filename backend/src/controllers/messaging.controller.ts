import { Request, Response, NextFunction } from 'express';
import { messagingService } from '../services/messaging.service.js';
import { ApiResponse } from '../utils/helpers.js';

export class MessagingController {
  // ============================================
  // DIRECT MEMOS
  // ============================================

  /**
   * Get user's conversations
   * GET /api/v1/memos/conversations
   */
  async getConversations(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await messagingService.getConversations(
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
   * Start or get conversation with a user
   * POST /api/v1/memos/conversations/user/:userId
   */
  async getOrCreateConversation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const conversationId = await messagingService.getOrCreateConversation(
        req.user!.userId,
        req.params.userId
      );
      res.json(ApiResponse.success({ conversationId }));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get conversation memos
   * GET /api/v1/memos/conversations/:id/memos
   */
  async getConversationMemos(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await messagingService.getConversationMemos(
        req.params.id,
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
   * Send direct memo
   * POST /api/v1/memos/conversations/:id/memos
   */
  async sendDirectMemo(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const memo = await messagingService.sendDirectMemo(
        req.params.id,
        req.user!.userId,
        req.body
      );
      res.status(201).json(ApiResponse.success(memo, 'Memo sent'));
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // GROUP MEMOS
  // ============================================

  /**
   * Get user's groups
   * GET /api/v1/memos/groups
   */
  async getGroups(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await messagingService.getGroups(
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
   * Create a new group
   * POST /api/v1/memos/groups
   */
  async createGroup(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const group = await messagingService.createGroup(req.user!.userId, req.body);
      res.status(201).json(ApiResponse.success(group, 'Group created'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get group memos
   * GET /api/v1/memos/groups/:id/memos
   */
  async getGroupMemos(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await messagingService.getGroupMemos(
        req.params.id,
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
   * Send group memo
   * POST /api/v1/memos/groups/:id/memos
   */
  async sendGroupMemo(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const memo = await messagingService.sendGroupMemo(
        req.params.id,
        req.user!.userId,
        req.body
      );
      res.status(201).json(ApiResponse.success(memo, 'Memo sent'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Add member to group
   * POST /api/v1/memos/groups/:id/members/:memberId
   */
  async addGroupMember(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await messagingService.addGroupMember(
        req.params.id,
        req.user!.userId,
        req.params.memberId
      );
      res.json(ApiResponse.success(null, 'Member added'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Remove member from group
   * DELETE /api/v1/memos/groups/:id/members/:memberId
   */
  async removeGroupMember(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await messagingService.removeGroupMember(
        req.params.id,
        req.user!.userId,
        req.params.memberId
      );
      res.json(ApiResponse.success(null, 'Member removed'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Join group by invite code
   * POST /api/v1/memos/groups/join/:inviteCode
   */
  async joinGroupByCode(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await messagingService.joinGroupByCode(
        req.user!.userId,
        req.params.inviteCode
      );
      res.json(ApiResponse.success(result, 'Joined group'));
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // COMMON
  // ============================================

  /**
   * Mark memo as read
   * POST /api/v1/memos/:id/read
   */
  async markMemoAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await messagingService.markMemoAsRead(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, 'Marked as read'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete memo
   * DELETE /api/v1/memos/:id
   */
  async deleteMemo(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await messagingService.deleteMemo(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, 'Memo deleted'));
    } catch (error) {
      next(error);
    }
  }
}

export const messagingController = new MessagingController();
