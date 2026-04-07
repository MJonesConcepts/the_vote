import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { presenceService } from '../services/presence.service.js';

const router = Router();

// POST /api/v1/presence/heartbeat
router.post('/heartbeat', authenticate, (req, res) => {
  const userId = req.user?.userId;
  if (userId) presenceService.heartbeat(userId);
  res.json({
    success: true,
    data: {
      ok: true,
      now: new Date().toISOString(),
    },
  });
});

// GET /api/v1/presence/online-users
router.get('/online-users', authenticate, (req, res) => {
  const onlineUserIds = presenceService.getOnlineUserIds();
  res.json({
    success: true,
    data: { onlineUserIds },
  });
});

export default router;

