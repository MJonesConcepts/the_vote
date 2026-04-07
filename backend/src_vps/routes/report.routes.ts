import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth.js';
import { validate, createReportSchema } from '../middleware/validation.js';
import { reportService } from '../services/report.service.js';
import { ApiResponse, asyncHandler } from '../utils/helpers.js';

const router = Router();

router.post(
  '/',
  authenticate,
  validate(createReportSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const report = await reportService.createReport(req.user!.userId, req.body);
    res.json(ApiResponse.success(report, 'Report submitted'));
  })
);

export default router;
