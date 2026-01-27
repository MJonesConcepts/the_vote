import { Router, Request, Response } from 'express';
import { postService } from '../services/post.service.js';
import { commentService } from '../services/comment.service.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { blockSuperuserInteractions, requireSuperuser } from '../middleware/permissions.js';
import {
  validate,
  createPostSchema,
  createCommentSchema,
} from '../middleware/validation.js';
import { ApiResponse, asyncHandler } from '../utils/helpers.js';

const router = Router();

/**
 * IMPORTANT:
 * Keep all existing routes. Add clean “actions” endpoints for:
 * - edit (already PATCH /:id)
 * - delete (already DELETE /:id)
 * - archive / unarchive
 * - hide / unhide (per-user)
 * - pin / unpin (per-user)
 *
 * These new endpoints are wired to postService methods that you should implement:
 * - archive(id, userId)
 * - unarchive(id, userId)
 * - hide(id, userId)
 * - unhide(id, userId)
 * - pin(id, userId)
 * - unpin(id, userId)
 */

// Create post
router.post(
  '/',
  authenticate,
  validate(createPostSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const post = await postService.create(req.user!.userId, req.body);
    res.status(201).json(ApiResponse.success(post, 'Post created'));
  })
);

// Get post by ID
router.get(
  '/:id',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const post = await postService.getById(req.params.id, req.user?.userId);
    res.json(ApiResponse.success(post));
  })
);

// Get user posts
router.get(
  '/user/:userId',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await postService.getUserPosts(
      req.params.userId,
      req.user?.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Update post (EDIT)
router.patch(
  '/:id',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const post = await postService.update(
      req.params.id,
      req.user!.userId,
      req.body
    );
    res.json(ApiResponse.success(post, 'Post updated'));
  })
);

// Delete post
router.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await postService.delete(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Post deleted'));
  })
);

/* =====================================================
   NEW: Archive / Unarchive (author-only)
===================================================== */

// Archive post
router.post(
  '/:id/moderation/deactivate',
  authenticate,
  requireSuperuser,
  asyncHandler(async (req: Request, res: Response) => {
    const post = await postService.adminArchive(req.params.id);
    res.json(ApiResponse.success(post, 'Post deactivated'));
  })
);

router.post(
  '/:id/moderation/activate',
  authenticate,
  requireSuperuser,
  asyncHandler(async (req: Request, res: Response) => {
    const post = await postService.adminUnarchive(req.params.id);
    res.json(ApiResponse.success(post, 'Post activated'));
  })
);

// Archive post (author)
router.post(
  '/:id/archive',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const post = await postService.archive(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(post, 'Post archived'));
  })
);

// Unarchive post
router.delete(
  '/:id/archive',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const post = await postService.unarchive(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(post, 'Post unarchived'));
  })
);

/* =====================================================
   NEW: Hide / Unhide (viewer-only, per-user)
===================================================== */

// Hide post (for current user only)
router.post(
  '/:id/hide',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await postService.hide(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Post hidden'));
  })
);

// Unhide post (for current user only)
router.delete(
  '/:id/hide',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await postService.unhide(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Post unhidden'));
  })
);

/* =====================================================
   NEW: Pin / Unpin (viewer-only, per-user)
===================================================== */

// Pin post (for current user only)
router.post(
  '/:id/pin',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await postService.pin(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Post pinned'));
  })
);

// Unpin post (for current user only)
router.delete(
  '/:id/pin',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await postService.unpin(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Post unpinned'));
  })
);

/* =====================================================
   Existing reactions
===================================================== */

// Yay post
router.post(
  '/:id/yay',
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await postService.yay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Yayed'));
  })
);

// Remove yay
router.delete(
  '/:id/yay',
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await postService.removeYay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Yay removed'));
  })
);

// Nay post
router.post(
  '/:id/nay',
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await postService.nay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Nayed'));
  })
);

// Remove nay
router.delete(
  '/:id/nay',
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await postService.removeNay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Nay removed'));
  })
);

// Bookmark post
router.post(
  '/:id/bookmark',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await postService.bookmark(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Bookmarked'));
  })
);

// Remove bookmark
router.delete(
  '/:id/bookmark',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await postService.removeBookmark(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(null, 'Bookmark removed'));
  })
);

// Share post
router.post(
  '/:id/share',
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    await postService.share(req.params.id, req.user!.userId, req.body.comment);
    res.json(ApiResponse.success(null, 'Shared'));
  })
);

// Get bookmarks
router.get(
  '/bookmarks/list',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await postService.getBookmarks(
      req.user!.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// === COMMENTS ===

// Create comment on post
router.post(
  '/:id/comments',
  authenticate,
  validate(createCommentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const comment = await commentService.createOnPost(
      req.params.id,
      req.user!.userId,
      req.body
    );
    res.status(201).json(ApiResponse.success(comment, 'Comment created'));
  })
);

// Get post comments
router.get(
  '/:id/comments',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await commentService.getPostComments(
      req.params.id,
      req.user?.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

export default router;
