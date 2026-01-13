import { Router, Request, Response } from 'express';
import { postService } from '../services/post.service.js';
import { commentService } from '../services/comment.service.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { validate, createPostSchema, createCommentSchema } from '../middleware/validation.js';
import { ApiResponse, asyncHandler } from '../utils/helpers.js';

const router = Router();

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

// Update post
router.patch(
  '/:id',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const post = await postService.update(req.params.id, req.user!.userId, req.body);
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

// Yay post
router.post(
  '/:id/yay',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await postService.yay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Yayed'));
  })
);

// Remove yay
router.delete(
  '/:id/yay',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await postService.removeYay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Yay removed'));
  })
);

// Nay post
router.post(
  '/:id/nay',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await postService.nay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Nayed'));
  })
);

// Remove nay
router.delete(
  '/:id/nay',
  authenticate,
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
