import { Router, Request, Response } from 'express';
import { userService } from '../services/user.service.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { validate, updateProfileSchema, idParamSchema } from '../middleware/validation.js';
import { ApiResponse, asyncHandler } from '../utils/helpers.js';
import { uploadAvatar, uploadCoverImage, removeAvatar, upload } from '../controllers/avatar.controller.js';

const router = Router();

/**
 * =====================================================
 * AVATAR
 * =====================================================
 * Existing routes (DO NOT REMOVE):
 *   POST   /avatar
 *   DELETE /avatar
 *
 * Added aliases to match frontend:
 *   POST   /profile/avatar
 *   DELETE /profile/avatar
 */

// Upload avatar (existing)
router.post(
  '/avatar',
  authenticate,
  upload.single('avatar'),
  asyncHandler(uploadAvatar)
);

// ✅ Alias: Upload avatar (frontend expects /users/profile/avatar)
router.post(
  '/profile/avatar',
  authenticate,
  upload.single('avatar'),
  asyncHandler(uploadAvatar)
);

// ✅ Upload cover image (frontend expects /users/profile/cover)
router.post(
  '/profile/cover',
  authenticate,
  upload.single('coverImage'),
  asyncHandler(uploadCoverImage)
);

// Remove avatar (existing)
router.delete(
  '/avatar',
  authenticate,
  asyncHandler(removeAvatar)
);

// ✅ Alias: Remove avatar (frontend expects /users/profile/avatar)
router.delete(
  '/profile/avatar',
  authenticate,
  asyncHandler(removeAvatar)
);

// Get user by username
router.get(
  '/username/:username',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.getByUsername(req.params.username, req.user?.userId);
    res.json(ApiResponse.success(user));
  })
);

// Get user by Matrix user ID
router.get(
  '/matrix/:matrixUserId',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.getByMatrixUserId(
      req.params.matrixUserId,
      req.user?.userId
    );
    res.json(ApiResponse.success(user));
  })
);

// Get user by ID
router.get(
  '/:id',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.getById(req.params.id, req.user?.userId);
    res.json(ApiResponse.success(user));
  })
);

// Update profile
router.patch(
  '/profile',
  authenticate,
  validate(updateProfileSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.updateProfile(req.user!.userId, req.body);
    res.json(ApiResponse.success(user, 'Profile updated'));
  })
);

// Follow user
router.post(
  '/:id/follow',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await userService.follow(req.user!.userId, req.params.id);
    res.json(ApiResponse.success(null, 'Followed successfully'));
  })
);

// Unfollow user
router.delete(
  '/:id/follow',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await userService.unfollow(req.user!.userId, req.params.id);
    res.json(ApiResponse.success(null, 'Unfollowed successfully'));
  })
);

// Get followers
router.get(
  '/:id/followers',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await userService.getFollowers(
      req.params.id,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Get following
router.get(
  '/:id/following',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await userService.getFollowing(
      req.params.id,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Send associate request
router.post(
  '/:id/associate',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await userService.sendAssociateRequest(req.user!.userId, req.params.id);
    res.json(ApiResponse.success(null, 'Associate request sent'));
  })
);

// Accept associate request
router.post(
  '/associate/:requestId/accept',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await userService.acceptAssociateRequest(req.user!.userId, req.params.requestId);
    res.json(ApiResponse.success(null, 'Associate request accepted'));
  })
);

// Reject associate request
router.post(
  '/associate/:requestId/reject',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await userService.rejectAssociateRequest(req.user!.userId, req.params.requestId);
    res.json(ApiResponse.success(null, 'Associate request rejected'));
  })
);

// Remove associate
router.delete(
  '/:id/associate',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await userService.removeAssociate(req.user!.userId, req.params.id);
    res.json(ApiResponse.success(null, 'Associate removed'));
  })
);

// Get associates
router.get(
  '/:id/associates',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await userService.getAssociates(
      req.params.id,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Get pending associate requests
router.get(
  '/associate/pending',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const requests = await userService.getPendingRequests(req.user!.userId);
    res.json(ApiResponse.success(requests));
  })
);

// Get sent (outgoing) pending associate requests
router.get(
  '/associate/sent',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const requests = await userService.getSentPendingRequests(req.user!.userId);
    res.json(ApiResponse.success(requests));
  })
);

// Block user
router.post(
  '/:id/block',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await userService.blockUser(req.user!.userId, req.params.id);
    res.json(ApiResponse.success(null, 'User blocked'));
  })
);

// Unblock user
router.delete(
  '/:id/block',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await userService.unblockUser(req.user!.userId, req.params.id);
    res.json(ApiResponse.success(null, 'User unblocked'));
  })
);

// Get blocked users
router.get(
  '/blocked/list',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const blocked = await userService.getBlockedUsers(req.user!.userId);
    res.json(ApiResponse.success(blocked));
  })
);

// Get suggested users
router.get(
  '/suggested/list',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { limit } = req.query;
    const suggestions = await userService.getSuggestedUsers(
      req.user!.userId,
      Number(limit) || 10
    );
    res.json(ApiResponse.success(suggestions));
  })
);

// Search users
router.get(
  '/search/query',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { q, page, limit } = req.query;
    const result = await userService.searchUsers(
      String(q),
      req.user?.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// ── FCM token registration (Android push notifications) ───────────────────────
router.put(
  '/me/fcm-token',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { token } = req.body;
    if (!token || typeof token !== 'string') {
      return res.status(400).json(ApiResponse.error('token is required'));
    }
    await userService.updateFcmToken(req.user!.userId, token);
    res.json(ApiResponse.success(null, 'FCM token registered'));
  })
);

export default router;
