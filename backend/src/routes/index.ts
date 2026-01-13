import { Router } from 'express';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import postRoutes from './post.routes.js';
import primerRoutes from './primer.routes.js';
import propositionRoutes from './proposition.routes.js';
import messagingRoutes from './messaging.routes.js';
import feedRoutes from './feed.routes.js';
import notificationRoutes from './notification.routes.js';
import storyRoutes from './story.routes.js';
import searchRoutes from './search.routes.js';
import commentRoutes from './comment.routes.js';

const router = Router();

// Health check
router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Mount routes
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/posts', postRoutes);
router.use('/primers', primerRoutes);
router.use('/propositions', propositionRoutes);
router.use('/messaging', messagingRoutes);
router.use('/feed', feedRoutes);
router.use('/notifications', notificationRoutes);
router.use('/stories', storyRoutes);
router.use('/search', searchRoutes);
router.use('/comments', commentRoutes);

export default router;
