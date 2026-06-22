import { Router, Request, Response } from 'express';
import { propositionService } from '../services/proposition.service.js';
import { commentService } from '../services/comment.service.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { blockSuperuserInteractions } from '../middleware/permissions.js';
import { validate, createPropositionSchema, voteSchema, createCommentSchema } from '../middleware/validation.js';
import { ApiResponse, asyncHandler } from '../utils/helpers.js';

const router = Router();

// Create proposition
router.post(
  '/',
  authenticate,
  validate(createPropositionSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const proposition = await propositionService.create(req.user!.userId, req.body);
    res.status(201).json(ApiResponse.success(proposition, 'Proposition created'));
  })
);

// Get active propositions (currently voting)
router.get(
  '/status/active',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await propositionService.getActive(
      req.user?.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Get closed propositions (results)
router.get(
  '/status/results',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await propositionService.getResults(
      req.user?.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

router.get(
  '/',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, category, status } = req.query;

    const categoryValue =
      typeof category === 'string' && category !== '' && category !== 'undefined'
        ? category
        : undefined;

    const statusValue =
      typeof status === 'string' && status !== '' && status !== 'undefined'
        ? status
        : undefined;

    const result = await propositionService.getFeed(
      req.user?.userId,
      Number(page),
      Number(limit),
      categoryValue,
      statusValue
    );

    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

/**
 * USER PROPOSITIONS
 * GET /api/v1/propositions/user/:id?page=&limit=
 */
router.get(
  '/user/:id',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await propositionService.getByUser(
      req.params.id,
      req.user?.userId,
      page ? Number(page) : undefined,
      limit ? Number(limit) : undefined
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

// Get proposition by ID
// Get proposition by ID
router.get(
  '/:id',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const proposition = await propositionService.getById(req.params.id, req.user?.userId);
    res.json(ApiResponse.success(proposition));
  })
);

// Vote on proposition
router.post(
  '/:id/vote',
  authenticate,
  blockSuperuserInteractions,
  validate(voteSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { optionId, isAnonymous, textResponse } = req.body;
    const result = await propositionService.vote(
      req.params.id,
      req.user!.userId,
      optionId,
      isAnonymous,
      textResponse
    );
    res.json(ApiResponse.success(result, 'Vote recorded'));
  })
);

// Yay proposition
router.post(
  '/:id/yay',
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await propositionService.yay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Yayed'));
  })
);

// Remove yay
router.delete(
  '/:id/yay',
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await propositionService.removeYay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Yay removed'));
  })
);

// Nay proposition
router.post(
  '/:id/nay',
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await propositionService.nay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Nayed'));
  })
);

// Remove nay
router.delete(
  '/:id/nay',
  authenticate,
  blockSuperuserInteractions,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await propositionService.removeNay(req.params.id, req.user!.userId);
    res.json(ApiResponse.success(result, 'Nay removed'));
  })
);

// === COMMENTS ===

// Create comment on proposition
router.post(
  '/:id/comments',
  authenticate,
  validate(createCommentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const comment = await commentService.createOnProposition(
      req.params.id,
      req.user!.userId,
      req.body
    );
    res.status(201).json(ApiResponse.success(comment, 'Comment created'));
  })
);

// Get proposition comments
router.get(
  '/:id/comments',
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit } = req.query;
    const result = await commentService.getPropositionComments(
      req.params.id,
      req.user?.userId,
      Number(page),
      Number(limit)
    );
    res.json(ApiResponse.paginated(result.data, result.pagination));
  })
);

export default router;
