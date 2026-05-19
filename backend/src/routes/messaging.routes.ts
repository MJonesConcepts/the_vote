import { Router, Request, Response } from 'express';
import { messagingService } from '../services/messaging.service.js';
import { socketService } from '../services/socket.service.js';
import { authenticate } from '../middleware/auth.js';
import {
  validate,
  sendMemoSchema,
  createGroupSchema,
  createMemoContactSchema,
  updateMemoContactSchema,
  idParamSchema,
  paginationSchema,
  callTokenSchema,
  callInviteSchema,
} from '../middleware/validation.js';
import { ApiResponse, asyncHandler } from '../utils/helpers.js';
import { memoUpload, uploadMemoMedia } from '../controllers/memoMedia.controller.js';
import { memoContactsController } from '../controllers/memoContacts.controller.js';
import { matrixAuthController } from '../controllers/matrixAuth.controller.js';

const router = Router();

// ============================================
// DIRECT MEMOS
// ============================================

// Upload memo media
router.post(
  '/media',
  authenticate,
  memoUpload.array('files', 6),
  asyncHandler(uploadMemoMedia)
);

// Matrix call token (for custom call UI)
router.get(
  '/call-preflight',
  authenticate,
  (req: Request, res: Response, next) => matrixAuthController.getCallPreflight(req, res, next)
);

router.post(
  '/call-token',
  authenticate,
  validate(callTokenSchema),
  (req: Request, res: Response, next) => matrixAuthController.getCallToken(req, res, next)
);

router.post(
  '/call-invite',
  authenticate,
  validate(callInviteSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { conversationId, toUserId, mode } = req.body as {
      conversationId: string;
      toUserId: string;
      mode: 'voice' | 'video';
    };
    const result = await messagingService.relayCallInvite(
      conversationId,
      req.user!.userId,
      toUserId,
      mode
    );
    res.json(ApiResponse.success(result, 'Call invite relayed'));
  })
);

// Called by Android native Decline button — emits call:reject to the caller
router.post(
  '/call-reject',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { conversationId, callerId } = req.body as {
      conversationId: string;
      callerId: string;
    };
    if (!conversationId || !callerId) {
      return res.status(400).json(ApiResponse.error('conversationId and callerId required'));
    }
    socketService.emitToUser(callerId, 'call:reject', {
      conversationId,
      fromUserId: req.user!.userId,
      createdAt:  new Date().toISOString(),
    });
    res.json(ApiResponse.success(null, 'call:reject relayed'));
  })
);

// Called by Android native Accept button — emits call:accept to the caller
// without depending on the web app socket being ready
router.post(
  '/call-accept',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { conversationId, callerId } = req.body as {
      conversationId: string;
      callerId: string;
    };
    if (!conversationId || !callerId) {
      return res.status(400).json(ApiResponse.error('conversationId and callerId required'));
    }
    socketService.emitToUser(callerId, 'call:accept', {
      conversationId,
      fromUserId: req.user!.userId,
      createdAt:  new Date().toISOString(),
    });
    res.json(ApiResponse.success(null, 'call:accept relayed'));
  })
);

// Memo contacts (non-Vote)
router.get(
  '/contacts',
  authenticate,
  validate(paginationSchema),
  (req: Request, res: Response, next) => memoContactsController.list(req, res, next)
);

router.post(
  '/contacts',
  authenticate,
  validate(createMemoContactSchema),
  (req: Request, res: Response, next) => memoContactsController.create(req, res, next)
);

router.patch(
  '/contacts/:id',
  authenticate,
  validate(updateMemoContactSchema),
  (req: Request, res: Response, next) => memoContactsController.update(req, res, next)
);

router.delete(
  '/contacts/:id',
  authenticate,
  validate(idParamSchema),
  (req: Request, res: Response, next) => memoContactsController.remove(req, res, next)
);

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

// Get conversation memos
router.get(
  '/conversations/:id/memos',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await messagingService.getConversationMemos(
      req.params.id,
      req.user!.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Send direct memo
router.post(
  '/conversations/:id/memos',
  authenticate,
  validate(sendMemoSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const memo = await messagingService.sendDirectMemo(
      req.params.id,
      req.user!.userId,
      req.body
    );
    res.status(201).json(ApiResponse.success(memo, 'Memo sent'));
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

// Get group memos
router.get(
  '/groups/:id/memos',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await messagingService.getGroupMemos(
      req.params.id,
      req.user!.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Send group memo
router.post(
  '/groups/:id/memos',
  authenticate,
  validate(sendMemoSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const memo = await messagingService.sendGroupMemo(
      req.params.id,
      req.user!.userId,
      req.body
    );
    res.status(201).json(ApiResponse.success(memo, 'Memo sent'));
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
// MEMO ACTIONS
// ============================================

// Mark memo as read
router.post(
  '/:id/read',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await messagingService.markMemoAsRead(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Marked as read'));
  })
);

// Delete memo
router.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await messagingService.deleteMemo(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Memo deleted'));
  })
);

export default router;
