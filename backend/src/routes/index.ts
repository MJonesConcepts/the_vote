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
import { requireApprovedIdentityForMutations } from '../middleware/auth.js';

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
router.use('/users', requireApprovedIdentityForMutations, userRoutes);
router.use('/posts', requireApprovedIdentityForMutations, postRoutes);
router.use('/primers', requireApprovedIdentityForMutations, primerRoutes);
router.use('/drafts', requireApprovedIdentityForMutations, draftRoutes);
router.use('/propositions', requireApprovedIdentityForMutations, propositionRoutes);
router.use('/memos', requireApprovedIdentityForMutations, messagingRoutes);
router.use('/feed', requireApprovedIdentityForMutations, feedRoutes);
router.use('/notifications', requireApprovedIdentityForMutations, notificationRoutes);
router.use('/stories', requireApprovedIdentityForMutations, storyRoutes);
router.use('/search', searchRoutes);
router.use('/comments', requireApprovedIdentityForMutations, commentRoutes);
router.use('/channels', requireApprovedIdentityForMutations, channelRoutes);
router.use('/videos', requireApprovedIdentityForMutations, videoRoutes);
router.use('/playlists', requireApprovedIdentityForMutations, playlistRoutes);
router.use('/adposts', requireApprovedIdentityForMutations, adPostRoutes);
router.use('/reports', requireApprovedIdentityForMutations, reportRoutes);
router.use('/presence', requireApprovedIdentityForMutations, presenceRoutes);
router.use('/communities', requireApprovedIdentityForMutations, communityRoutes);
router.use('/nodes', nodeRoutes);
router.use('/zkid', zkidRoutes);
router.use('/identity-verification', identityVerificationRoutes);
router.use('/admin', adminRoutes);

export default router;
