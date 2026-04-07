import prisma from '../config/database.js';
import config from '../config/index.js';
import { CreateStoryRequest } from '../types/index.js';
import { sanitizeUser, AppError } from '../utils/helpers.js';

interface StoryResponse {
  id: string;
  author: any;
  mediaUrl: string;
  mediaType: string;
  caption: string | null;
  viewCount: number;
  hasViewed?: boolean;
  expiresAt: Date;
  createdAt: Date;
}

interface UserStoriesResponse {
  user: any;
  stories: StoryResponse[];
  hasUnviewed: boolean;
}

export class StoryService {
  // Create story
  async create(userId: string, data: CreateStoryRequest): Promise<StoryResponse> {
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + config.storyExpirationHours);

    const story = await prisma.story.create({
      data: {
        authorId: userId,
        mediaUrl: data.mediaUrl,
        mediaType: data.mediaType,
        caption: data.caption,
        visibility: data.visibility || 'PUBLIC',
        expiresAt,
      },
      include: {
        author: true,
        _count: { select: { views: true } },
      },
    });

    return this.formatStory(story, userId);
  }

  // Get stories from followed users
  async getFollowingStories(userId: string): Promise<UserStoriesResponse[]> {
    // Get following IDs
    const following = await prisma.follow.findMany({
      where: { followerId: userId },
      select: { followingId: true },
    });
    const followingIds = following.map((f) => f.followingId);

    // Include self
    const authorIds = [...followingIds, userId];

    // Get active stories
    const stories = await prisma.story.findMany({
      where: {
        authorId: { in: authorIds },
        expiresAt: { gt: new Date() },
        OR: [
          { visibility: 'PUBLIC' },
          { visibility: 'FOLLOWERS_ONLY', authorId: { in: followingIds } },
          { authorId: userId },
        ],
      },
      include: {
        author: true,
        views: {
          where: { viewerId: userId },
          select: { id: true },
        },
        _count: { select: { views: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Group by user
    const userStoriesMap = new Map<string, any[]>();
    for (const story of stories) {
      const authorId = story.authorId;
      if (!userStoriesMap.has(authorId)) {
        userStoriesMap.set(authorId, []);
      }
      userStoriesMap.get(authorId)!.push(story);
    }

    // Format response
    const result: UserStoriesResponse[] = [];
    for (const [authorId, userStories] of userStoriesMap) {
      const author = userStories[0].author;
      const hasUnviewed = userStories.some((s) => s.views.length === 0);
      
      result.push({
        user: sanitizeUser(author),
        stories: userStories.map((s) => this.formatStory(s, userId)),
        hasUnviewed,
      });
    }

    // Sort: own stories first, then by unviewed, then by latest
    result.sort((a, b) => {
      if (a.user.id === userId) return -1;
      if (b.user.id === userId) return 1;
      if (a.hasUnviewed && !b.hasUnviewed) return -1;
      if (!a.hasUnviewed && b.hasUnviewed) return 1;
      return 0;
    });

    return result;
  }

  // Get user's stories
  async getUserStories(userId: string, viewerId?: string): Promise<StoryResponse[]> {
    const stories = await prisma.story.findMany({
      where: {
        authorId: userId,
        expiresAt: { gt: new Date() },
      },
      include: {
        author: true,
        views: viewerId
          ? { where: { viewerId }, select: { id: true } }
          : false,
        _count: { select: { views: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return stories.map((s) => this.formatStory(s, viewerId));
  }

  // View story
  async viewStory(storyId: string, userId: string): Promise<void> {
    const story = await prisma.story.findUnique({
      where: { id: storyId },
    });

    if (!story) {
      throw new AppError('Story not found', 404);
    }

    if (story.expiresAt < new Date()) {
      throw new AppError('Story has expired', 404);
    }

    // Check if already viewed
    const existingView = await prisma.storyView.findUnique({
      where: { storyId_viewerId: { storyId, viewerId: userId } },
    });

    if (!existingView) {
      await prisma.storyView.create({
        data: {
          storyId,
          viewerId: userId,
        },
      });
    }
  }

  // Get story viewers (only for story owner)
  async getViewers(storyId: string, userId: string) {
    const story = await prisma.story.findUnique({
      where: { id: storyId },
    });

    if (!story) {
      throw new AppError('Story not found', 404);
    }

    if (story.authorId !== userId) {
      throw new AppError('Not authorized', 403);
    }

    const views = await prisma.storyView.findMany({
      where: { storyId },
      include: { viewer: true },
      orderBy: { viewedAt: 'desc' },
    });

    return views.map((v) => ({
      user: sanitizeUser(v.viewer),
      viewedAt: v.viewedAt,
    }));
  }

  // Delete story
  async delete(storyId: string, userId: string): Promise<void> {
    const story = await prisma.story.findUnique({
      where: { id: storyId },
    });

    if (!story) {
      throw new AppError('Story not found', 404);
    }

    if (story.authorId !== userId) {
      throw new AppError('Not authorized', 403);
    }

    await prisma.story.delete({
      where: { id: storyId },
    });
  }

  // Clean up expired stories (called by cron job)
  async cleanupExpired(): Promise<number> {
    const result = await prisma.story.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    return result.count;
  }

  // Helper to format story
  private formatStory(story: any, viewerId?: string): StoryResponse {
    return {
      id: story.id,
      author: sanitizeUser(story.author),
      mediaUrl: story.mediaUrl,
      mediaType: story.mediaType,
      caption: story.caption,
      viewCount: story._count?.views || 0,
      hasViewed: story.views ? story.views.length > 0 : undefined,
      expiresAt: story.expiresAt,
      createdAt: story.createdAt,
    };
  }
}

export const storyService = new StoryService();
