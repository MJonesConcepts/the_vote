/**
 * MODELS LAYER
 * ============
 * 
 * In this project, models are defined in two places:
 * 
 * 1. **Prisma Schema** (`prisma/schema.prisma`)
 *    - Defines the database schema
 *    - Prisma Client auto-generates TypeScript types
 *    - Handles all database operations (CRUD)
 * 
 * 2. **Type Definitions** (`src/types/index.ts`)
 *    - Request/Response types for API
 *    - Custom business logic types
 *    - Extended types not in database
 * 
 * This file re-exports Prisma models for convenience.
 * 
 * USAGE:
 * ```typescript
 * import { User, Post, Primer, Proposition } from './models';
 * ```
 */

// Re-export all Prisma-generated model types
export type {
  User,
  Session,
  RefreshToken,
  Associate,
  Follow,
  Block,
  Post,
  Primer,
  Proposition,
  VoteOption,
  Vote,
  PropositionResult,
  Yay,
  Nay,
  Comment,
  Share,
  Bookmark,
  Conversation,
  Group,
  GroupMember,
  Memo,
  Story,
  StoryView,
  Poll,
  PollOption,
  PollResponse,
  Hashtag,
  PostHashtag,
  PrimerHashtag,
  PropositionHashtag,
  Mention,
  Notification,
  Report,
} from '@prisma/client';

// Re-export enums
export {
  AssociateStatus,
  PrimerStatus,
  PropositionStatus,
  GroupRole,
  MemoType,
  NotificationType,
  ReportReason,
  ReportStatus,
  Visibility,
  Category,
} from '@prisma/client';

// Re-export Prisma client for direct database access
export { default as prisma } from '../config/database.js';
