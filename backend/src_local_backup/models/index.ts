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

// String-based enums (schema uses plain strings, not Prisma enums)
export const AssociateStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
} as const;
export type AssociateStatus = typeof AssociateStatus[keyof typeof AssociateStatus];

export const PrimerStatus = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  VOTING: 'VOTING',
  CLOSED: 'CLOSED',
  ARCHIVED: 'ARCHIVED',
} as const;
export type PrimerStatus = typeof PrimerStatus[keyof typeof PrimerStatus];

export const PropositionStatus = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  VOTING: 'VOTING',
  CLOSED: 'CLOSED',
  ARCHIVED: 'ARCHIVED',
} as const;
export type PropositionStatus = typeof PropositionStatus[keyof typeof PropositionStatus];

export const GroupRole = {
  ADMIN: 'ADMIN',
  MEMBER: 'MEMBER',
} as const;
export type GroupRole = typeof GroupRole[keyof typeof GroupRole];

export const MemoType = {
  TEXT: 'TEXT',
  IMAGE: 'IMAGE',
  VIDEO: 'VIDEO',
  AUDIO: 'AUDIO',
  FILE: 'FILE',
  POLL: 'POLL',
  LOCATION: 'LOCATION',
  CONTACT: 'CONTACT',
  STICKER: 'STICKER',
  CALL: 'CALL',
} as const;
export type MemoType = typeof MemoType[keyof typeof MemoType];

export const NotificationType = {
  FOLLOW: 'FOLLOW',
  ASSOCIATE_REQUEST: 'ASSOCIATE_REQUEST',
  ASSOCIATE_ACCEPTED: 'ASSOCIATE_ACCEPTED',
  YAY: 'YAY',
  NAY: 'NAY',
  COMMENT: 'COMMENT',
  MENTION: 'MENTION',
  VOTE: 'VOTE',
  PROPOSITION_RESULT: 'PROPOSITION_RESULT',
  MEMO: 'MEMO',
  GROUP_INVITE: 'GROUP_INVITE',
  SYSTEM: 'SYSTEM',
} as const;
export type NotificationType = typeof NotificationType[keyof typeof NotificationType];

export const ReportReason = {
  SPAM: 'SPAM',
  HARASSMENT: 'HARASSMENT',
  HATE_SPEECH: 'HATE_SPEECH',
  VIOLENCE: 'VIOLENCE',
  NUDITY: 'NUDITY',
  FALSE_INFORMATION: 'FALSE_INFORMATION',
  IMPERSONATION: 'IMPERSONATION',
  COPYRIGHT: 'COPYRIGHT',
  OTHER: 'OTHER',
} as const;
export type ReportReason = typeof ReportReason[keyof typeof ReportReason];

export const ReportStatus = {
  PENDING: 'PENDING',
  REVIEWED: 'REVIEWED',
  RESOLVED: 'RESOLVED',
  DISMISSED: 'DISMISSED',
} as const;
export type ReportStatus = typeof ReportStatus[keyof typeof ReportStatus];

export const Visibility = {
  PUBLIC: 'PUBLIC',
  ASSOCIATES_ONLY: 'ASSOCIATES_ONLY',
  FOLLOWERS_ONLY: 'FOLLOWERS_ONLY',
  PRIVATE: 'PRIVATE',
} as const;
export type Visibility = typeof Visibility[keyof typeof Visibility];

export const Category = {
  POLITICS: 'POLITICS',
  SCIENCE: 'SCIENCE',
  TECHNOLOGY: 'TECHNOLOGY',
  HEALTH: 'HEALTH',
  ENVIRONMENT: 'ENVIRONMENT',
  ECONOMY: 'ECONOMY',
  EDUCATION: 'EDUCATION',
  SOCIAL: 'SOCIAL',
  CULTURE: 'CULTURE',
  SPORTS: 'SPORTS',
  OTHER: 'OTHER',
} as const;
export type Category = typeof Category[keyof typeof Category];

// Re-export Prisma client for direct database access
export { default as prisma } from '../config/database.js';
