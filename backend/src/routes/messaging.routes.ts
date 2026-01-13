import { Router, Request, Response } from 'express';
import { messagingService } from '../services/messaging.service.js';
import { authenticate } from '../middleware/auth.js';
import { validate, sendMessageSchema, createGroupSchema } from '../middleware/validation.js';
import { ApiResponse, asyncHandler } from '../utils/helpers.js';

const router = Router();

// ============================================
// DIRECT MESSAGES
// ============================================

// Get conversations
router.get(
  '/conversations',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await messagingService.getConversations(
      req.user!.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Get or create conversation with user
router.post(
  '/conversations/:userId',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const conversationId = await messagingService.getOrCreateConversation(
      req.user!.userId,
      req.params.userId
    );
    res.json(ApiResponse.success({ conversationId }));
  })
);

// Get conversation messages
router.get(
  '/conversations/:id/messages',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await messagingService.getConversationMessages(
      req.params.id,
      req.user!.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Send direct message
router.post(
  '/conversations/:id/messages',
  authenticate,
  validate(sendMessageSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const message = await messagingService.sendDirectMessage(
      req.params.id,
      req.user!.userId,
      req.body
    );
    res.status(201).json(ApiResponse.success(message, 'Message sent'));
  })
);

// ============================================
// GROUPS
// ============================================

// Create group
router.post(
  '/groups',
  authenticate,
  validate(createGroupSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const group = await messagingService.createGroup(req.user!.userId, req.body);
    res.status(201).json(ApiResponse.success(group, 'Group created'));
  })
);

// Get user groups
router.get(
  '/groups',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await messagingService.getGroups(
      req.user!.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Get group messages
router.get(
  '/groups/:id/messages',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await messagingService.getGroupMessages(
      req.params.id,
      req.user!.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Send group message
router.post(
  '/groups/:id/messages',
  authenticate,
  validate(sendMessageSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const message = await messagingService.sendGroupMessage(
      req.params.id,
      req.user!.userId,
      req.body
    );
    res.status(201).json(ApiResponse.success(message, 'Message sent'));
  })
);

// Add member to group
router.post(
  '/groups/:id/members/:memberId',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await messagingService.addGroupMember(
      req.params.id,
      req.user!.userId,
      req.params.memberId
    );
    res.json(ApiResponse.success(null, 'Member added'));
  })
);

// Remove member from group
router.delete(
  '/groups/:id/members/:memberId',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await messagingService.removeGroupMember(
      req.params.id,
      req.user!.userId,
      req.params.memberId
    );
    res.json(ApiResponse.success(null, 'Member removed'));
  })
);

// Join group by invite code
router.post(
  '/groups/join/:inviteCode',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await messagingService.joinGroupByCode(
      req.user!.userId,
      req.params.inviteCode
    );
    res.json(ApiResponse.success(result, 'Joined group'));
  })
);

// ============================================
// MESSAGE ACTIONS
// ============================================

// Mark message as read
router.post(
  '/messages/:id/read',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await messagingService.markAsRead(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Marked as read'));
  })
);

// Delete message
router.delete(
  '/messages/:id',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await messagingService.deleteMessage(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Message deleted'));
  })
);

export default router;
