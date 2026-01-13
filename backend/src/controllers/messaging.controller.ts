import { Request, Response, NextFunction } from 'express';
import { messagingService } from '../services/messaging.service.js';
import { ApiResponse } from '../utils/helpers.js';

export class MessagingController {
  // ============================================
  // DIRECT MESSAGES
  // ============================================

  /**
   * Get user's conversations
   * GET /api/v1/messaging/conversations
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
   * POST /api/v1/messaging/conversations/user/:userId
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
   * Get conversation messages
   * GET /api/v1/messaging/conversations/:id/messages
   */
  async getConversationMessages(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await messagingService.getConversationMessages(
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
   * Send direct message
   * POST /api/v1/messaging/conversations/:id/messages
   */
  async sendDirectMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const message = await messagingService.sendDirectMessage(
        req.params.id,
        req.user!.userId,
        req.body
      );
      res.status(201).json(ApiResponse.success(message, 'Message sent'));
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // GROUP MESSAGES
  // ============================================

  /**
   * Get user's groups
   * GET /api/v1/messaging/groups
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
   * POST /api/v1/messaging/groups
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
   * Get group messages
   * GET /api/v1/messaging/groups/:id/messages
   */
  async getGroupMessages(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await messagingService.getGroupMessages(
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
   * Send group message
   * POST /api/v1/messaging/groups/:id/messages
   */
  async sendGroupMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const message = await messagingService.sendGroupMessage(
        req.params.id,
        req.user!.userId,
        req.body
      );
      res.status(201).json(ApiResponse.success(message, 'Message sent'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Add member to group
   * POST /api/v1/messaging/groups/:id/members/:memberId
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
   * DELETE /api/v1/messaging/groups/:id/members/:memberId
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
   * POST /api/v1/messaging/groups/join/:inviteCode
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
   * Mark message as read
   * POST /api/v1/messaging/messages/:id/read
   */
  async markAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await messagingService.markAsRead(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, 'Marked as read'));
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete message
   * DELETE /api/v1/messaging/messages/:id
   */
  async deleteMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await messagingService.deleteMessage(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, 'Message deleted'));
    } catch (error) {
      next(error);
    }
  }
}

export const messagingController = new MessagingController();
