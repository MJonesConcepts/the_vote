import { Router, Request, Response } from 'express';
import prisma from '../config/database.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

// POST /api/v1/presence/heartbeat — update lastSeen for authenticated user
router.post('/heartbeat', authenticate, async (req: Request, res: Response) => {
  try {
    await prisma.user.update({
      where: { id: req.user!.userId },
      data: { lastSeen: new Date() },
    });
    res.json({ ok: true });
  } catch {
    res.json({ ok: true }); // non-critical, always return ok
  }
});

export default router;
