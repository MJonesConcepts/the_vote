import cron from 'node-cron';
import prisma from '../config/database.js';
import { propositionService } from '../services/proposition.service.js';
import { storyService } from '../services/story.service.js';
import { blockchain } from '../services/blockchain.service.js';

// Close expired propositions and calculate results
// Runs every hour
export const closeExpiredPropositions = cron.schedule('0 * * * *', async () => {
  console.log('Running: Close expired propositions');
  
  try {
    const expiredPropositions = await prisma.proposition.findMany({
      where: {
        status: 'VOTING',
        votingEndsAt: { lte: new Date() },
      },
      select: { id: true },
    });

    for (const proposition of expiredPropositions) {
      try {
        await propositionService.closeVoting(proposition.id);
        console.log(`Closed proposition: ${proposition.id}`);
      } catch (error) {
        console.error(`Error closing proposition ${proposition.id}:`, error);
      }
    }

    console.log(`Closed ${expiredPropositions.length} propositions`);
  } catch (error) {
    console.error('Error in closeExpiredPropositions cron:', error);
  }
}, { scheduled: false });

// Clean up expired stories
// Runs every 15 minutes
export const cleanupExpiredStories = cron.schedule('*/15 * * * *', async () => {
  console.log('Running: Cleanup expired stories');
  
  try {
    const count = await storyService.cleanupExpired();
    console.log(`Cleaned up ${count} expired stories`);
  } catch (error) {
    console.error('Error in cleanupExpiredStories cron:', error);
  }
}, { scheduled: false });

// Clean up expired refresh tokens
// Runs daily at midnight
export const cleanupExpiredTokens = cron.schedule('0 0 * * *', async () => {
  console.log('Running: Cleanup expired tokens');
  
  try {
    const now = new Date();
    const expiredTokens = await prisma.refreshToken.findMany({
      where: { expiresAt: { lt: now } },
      select: { id: true, userId: true },
    });
    const result = expiredTokens.length
      ? await prisma.refreshToken.deleteMany({ where: { id: { in: expiredTokens.map((token) => token.id) } } })
      : { count: 0 };
    await Promise.all(expiredTokens.map((token) => blockchain.userLoggedOff({
      userId: token.userId,
      sessionId: token.id,
      method: "session_expired",
    })));
    console.log(`Cleaned up ${result.count} expired tokens`);
  } catch (error) {
    console.error('Error in cleanupExpiredTokens cron:', error);
  }
}, { scheduled: false });

// Send vote reminders for propositions ending soon
// Runs every 6 hours
export const sendVoteReminders = cron.schedule('0 */6 * * *', async () => {
  console.log('Running: Send vote reminders');
  
  try {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    const endingSoonPropositions = await prisma.proposition.findMany({
      where: {
        status: 'VOTING',
        votingEndsAt: {
          gte: new Date(),
          lte: tomorrow,
        },
      },
      include: {
        _count: { select: { votes: true } },
      },
    });

    for (const proposition of endingSoonPropositions) {
      // Get users who follow the author but haven't voted
      const followers = await prisma.follow.findMany({
        where: {
          followingId: proposition.authorId,
          follower: {
            votes: {
              none: { propositionId: proposition.id },
            },
          },
        },
        select: { followerId: true },
      });

      for (const follower of followers) {
        await prisma.notification.create({
          data: {
            receiverId: follower.followerId,
            type: 'VOTE_REMINDER',
            title: 'Voting Ends Soon',
            body: `Don't miss your chance to vote on "${proposition.title}"`,
            data: { propositionId: proposition.id },
          },
        });
      }
    }

    console.log(`Sent reminders for ${endingSoonPropositions.length} propositions`);
  } catch (error) {
    console.error('Error in sendVoteReminders cron:', error);
  }
}, { scheduled: false });

// Update hashtag trending scores
// Runs every hour
export const updateTrendingScores = cron.schedule('30 * * * *', async () => {
  console.log('Running: Update trending scores');
  
  try {
    // This is a simplified version - in production, you'd calculate
    // a more sophisticated trending score based on recent usage
    const oneDayAgo = new Date();
    oneDayAgo.setDate(oneDayAgo.getDate() - 1);

    // Decay old hashtag counts
    await prisma.hashtag.updateMany({
      where: {
        usageCount: { gt: 0 },
      },
      data: {
        usageCount: { multiply: 0.95 }, // 5% decay
      },
    });

    console.log('Updated trending scores');
  } catch (error) {
    console.error('Error in updateTrendingScores cron:', error);
  }
}, { scheduled: false });

// Blockchain snapshot — every 15 minutes
export const blockchainSnapshot = cron.schedule('*/15 * * * *', async () => {
  try {
    const [posts, drafts, primers, propositions, comments, yays, nays, votes] = await Promise.all([
      prisma.post.count(),
      prisma.draft.count(),
      prisma.primer.count(),
      prisma.proposition.count(),
      prisma.comment.count(),
      prisma.yay.count(),
      prisma.nay.count(),
      prisma.vote.count(),
    ]);
    await blockchain.snapshot({ posts, drafts, primers, propositions, comments, yays, nays, votes });
  } catch (error) {
    console.error('Error in blockchainSnapshot cron:', error);
  }
}, { scheduled: false });

// Start all cron jobs
export const startCronJobs = () => {
  closeExpiredPropositions.start();
  cleanupExpiredStories.start();
  cleanupExpiredTokens.start();
  sendVoteReminders.start();
  updateTrendingScores.start();
  blockchainSnapshot.start();
  console.log('✅ Cron jobs started');
};

// Stop all cron jobs
export const stopCronJobs = () => {
  closeExpiredPropositions.stop();
  cleanupExpiredStories.stop();
  cleanupExpiredTokens.stop();
  sendVoteReminders.stop();
  updateTrendingScores.stop();
  blockchainSnapshot.stop();
  console.log('Cron jobs stopped');
};
