import { Router } from 'express';
import authRoutes from './auth.routes.js';
import oauthRoutes from './oauth.routes.js';
import userRoutes from './user.routes.js';
import postRoutes from './post.routes.js';
import primerRoutes from './primer.routes.js';
import draftRoutes from './draft.routes.js';
import propositionRoutes from './proposition.routes.js';
import messagingRoutes from './messaging.routes.js';
import feedRoutes from './feed.routes.js';
import notificationRoutes from './notification.routes.js';
import storyRoutes from './story.routes.js';
import searchRoutes from './search.routes.js';
import commentRoutes from './comment.routes.js';
import channelRoutes from './channel.routes.js';
import videoRoutes from './video.routes.js';
import playlistRoutes from './playlist.routes.js';
import adPostRoutes from './adpost.routes.js';
import reportRoutes from './report.routes.js';
import presenceRoutes from './presence.routes.js';
import communityRoutes from './community.routes.js';
import nodeRoutes from './nodes.routes.js';
import zkidRoutes from './zkid.routes.js';
import identityVerificationRoutes from './identity-verification.routes.js';
import adminRoutes from './admin.routes.js';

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
router.use('/auth/oauth', oauthRoutes);
router.use('/users', userRoutes);
router.use('/posts', postRoutes);
router.use('/primers', primerRoutes);
router.use('/drafts', draftRoutes);
router.use('/propositions', propositionRoutes);
router.use('/memos', messagingRoutes);
router.use('/feed', feedRoutes);
router.use('/notifications', notificationRoutes);
router.use('/stories', storyRoutes);
router.use('/search', searchRoutes);
router.use('/comments', commentRoutes);
router.use('/channels', channelRoutes);
router.use('/videos', videoRoutes);
router.use('/playlists', playlistRoutes);
router.use('/adposts', adPostRoutes);
router.use('/reports', reportRoutes);
router.use('/presence', presenceRoutes);
router.use('/communities', communityRoutes);
router.use('/nodes', nodeRoutes);
router.use('/zkid', zkidRoutes);
router.use('/identity-verification', identityVerificationRoutes);
router.use('/admin', adminRoutes);

export default router;
