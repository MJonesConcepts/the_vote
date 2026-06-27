import { User, Post, Primer, Proposition, Comment, Memo, Notification } from '@prisma/client';

// ============================================
// REQUEST TYPES
// ============================================

export interface AuthRequest {
  email: string;
  password: string;
}

export interface RegisterRequest extends AuthRequest {
  username: string;
  displayName: string;
  location: string;
  timeZone: string;
  dateOfBirth?: Date;
}

export interface CreatePostRequest {
  content: string;
  mediaUrls?: string[];
  mediaTypes?: string[];
  visibility?: 'PUBLIC' | 'ASSOCIATES_ONLY' | 'FOLLOWERS_ONLY' | 'PRIVATE';
  isAnonymous?: boolean;
  postType?: 'STANDARD' | 'PUBLIC_SERVICE' | 'SPONSORED';
  communityId?: string;
}

export interface CreatePrimerRequest {
  title: string;
  content: string;
  mediaUrls?: string[];
  mediaTypes?: string[];
  category: Category;
  tags?: string[];
  options?: string[];
  visibility?: 'PUBLIC' | 'ASSOCIATES_ONLY' | 'FOLLOWERS_ONLY' | 'PRIVATE';
  isAnonymous?: boolean;
  allowTextResponse?: boolean;
  votingPeriodDays?: number;
  yayThreshold?: number;
  communityId?: string;
}

export type CreateDraftRequest = CreatePrimerRequest;

export interface CreatePropositionRequest {
  title: string;
  content: string;
  mediaUrls?: string[];
  mediaTypes?: string[];
  category: Category;
  tags?: string[];
  options: string[];
  visibility?: 'PUBLIC' | 'ASSOCIATES_ONLY' | 'FOLLOWERS_ONLY' | 'PRIVATE';
  isAnonymous?: boolean;
  allowTextResponse?: boolean;
  votingPeriodDays?: number;
}

export interface VoteRequest {
  optionId: string;
  isAnonymous?: boolean;
  textResponse?: string;
}

export interface CreateCommentRequest {
  content: string;
  mediaUrls?: string[];
  parentId?: string;
  isAnonymous?: boolean;
}

export interface SendMemoRequest {
  content?: string;
  mediaUrls?: string[];
  mediaTypes?: string[];
  memoType?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE' | 'POLL' | 'LOCATION' | 'CONTACT' | 'STICKER' | 'CALL';
  replyToId?: string;
}

export interface CreateGroupRequest {
  name: string;
  description?: string;
  avatar?: string;
  isPublic?: boolean;
  memberIds?: string[];
}

export interface CreateStoryRequest {
  mediaUrl: string;
  mediaType: string;
  caption?: string;
  visibility?: 'PUBLIC' | 'ASSOCIATES_ONLY' | 'FOLLOWERS_ONLY' | 'PRIVATE';
}

export interface CreateAdPostRequest {
  title?: string;
  content: string;
  mediaUrls?: string[];
  mediaTypes?: string[];
  linkUrl?: string;
  visibility?: 'PUBLIC' | 'ASSOCIATES_ONLY' | 'FOLLOWERS_ONLY' | 'PRIVATE';
  isAnonymous?: boolean;
}

export interface SearchRequest {
  query: string;
  type?: 'all' | 'users' | 'posts' | 'primers' | 'drafts' | 'propositions' | 'hashtags';
  page?: number;
  limit?: number;
}

export interface ReportRequest {
  contentType?: 'user' | 'post' | 'primer' | 'proposition' | 'comment' | 'memo';
  contentId?: string;
  reportedUserId?: string;
  reason: 'SPAM' | 'HARASSMENT' | 'HATE_SPEECH' | 'VIOLENCE' | 'NUDITY' | 'FALSE_INFORMATION' | 'IMPERSONATION' | 'COPYRIGHT' | 'OTHER';
  description?: string;
}

// ============================================
// RESPONSE TYPES
// ============================================

export interface AuthResponse {
  user: SafeUser;
  accessToken: string;
  refreshToken: string;
}

export interface SafeUser {
  id: string;
  email: string;
  username: string;
  displayName: string | null;
  avatar: string | null;
  coverImage: string | null;
  bio: string | null;
  location: string | null;
  timeZone: string | null;
  website: string | null;
  isVerified: boolean;
  isPrivate: boolean;
  emailVerified?: boolean;
  identityVerificationStatus?: string | null;
  identityVerifiedAt?: Date | null;
  identityReviewRequiredAt?: Date | null;
  role?: 'USER' | 'SUPERUSER';
  suspendedAt?: Date | null;
  createdAt: Date;
}

export interface UserProfile extends SafeUser {
  followersCount: number;
  followingCount: number;
  associatesCount: number;
  postsCount: number;
  primersCount: number;
  draftsCount: number;
  propositionsCount: number;
  votesCount: number;
  isFollowing?: boolean;
  isAssociate?: boolean;
  isAssociatePending?: boolean;
  isBlocked?: boolean;
}

export interface FeedItem {
  type: 'post' | 'primer' | 'draft' | 'proposition' | 'adpost' | 'result';
  id: string;
  author: SafeUser;
  content: string;
  title?: string;
  propositionCode?: string;
  postType?: string;
  mediaUrls: string[];
  mediaTypes: string[];
  visibility: string;
  isAnonymous: boolean;
  linkUrl?: string | null;
  approvedAt?: Date | null;
  viewCount?: number;
  clickCount?: number;
  allowTextResponse?: boolean;
  category?: string;
  tags?: string[];
  yayCount?: number;
  nayCount?: number;
  commentCount?: number;
  shareCount?: number;
  hasYayed?: boolean;
  hasNayed?: boolean;
  hasBookmarked?: boolean;
  createdAt: Date;
  updatedAt: Date;
  // Proposition specific
  options?: VoteOptionResponse[] | string[];
  status?: string;
  votingEndsAt?: Date;
  totalVotes?: number;
  hasVoted?: boolean;
  userVoteOptionId?: string;
  result?: boolean;
}

export interface VoteOptionResponse {
  id: string;
  text: string;
  voteCount: number;
  percentage: number;
}

export interface ConversationResponse {
  id: string;
  otherUser: SafeUser;
  lastMemo: MemoResponse | null;
  unreadCount: number;
  lastMemoAt: Date | null;
}

export interface MemoResponse {
  id: string;
  sender: SafeUser;
  content: string | null;
  mediaUrls: string[];
  mediaTypes: string[];
  memoType: string;
  conversationId?: string | null;
  groupId?: string | null;
  replyTo?: MemoResponse;
  isEdited: boolean;
  isDeleted: boolean;
  isRead: boolean;
  isDelivered: boolean;
  createdAt: Date;
}

export interface MemoContactResponse {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  label?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NotificationResponse {
  id: string;
  type: string;
  title: string | null;
  body: string | null;
  sender: SafeUser | null;
  data: any;
  isRead: boolean;
  createdAt: Date;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
  };
}

export interface TrendingHashtag {
  id: string;
  tag: string;
  usageCount: number;
  trendingScore: number;
}

export interface SearchResults {
  users?: SafeUser[];
  posts?: FeedItem[];
  primers?: FeedItem[];
  drafts?: FeedItem[];
  propositions?: FeedItem[];
  hashtags?: TrendingHashtag[];
}

// ============================================
// ENUMS
// ============================================

export type Category = 
  | 'POLITICS'
  | 'TECHNOLOGY'
  | 'SCIENCE'
  | 'HEALTH'
  | 'EDUCATION'
  | 'ENVIRONMENT'
  | 'ECONOMY'
  | 'SOCIAL'
  | 'ENTERTAINMENT'
  | 'SPORTS'
  | 'LIFESTYLE'
  | 'LOCAL'
  | 'GLOBAL'
  | 'OTHER';

// ============================================
// SOCKET EVENTS
// ============================================

export interface SocketEvents {
  // Connection
  'connect': () => void;
  'disconnect': () => void;
  'error': (error: Error) => void;
  
  // Memos
  'memo:new': (memo: MemoResponse) => void;
  'memo:read': (data: { memoId: string; readBy: string }) => void;
  'memo:delivered': (data: { memoId: string; deliveredTo: string }) => void;
  'memo:typing': (data: { conversationId?: string; groupId?: string; userId: string }) => void;
  'memo:stop_typing': (data: { conversationId?: string; groupId?: string; userId: string }) => void;
  
  // Real-time updates
  'vote:new': (data: { propositionId: string; optionId: string; newCounts: VoteOptionResponse[] }) => void;
  'yay:new': (data: { contentType: string; contentId: string; userId: string; newCount: number }) => void;
  'nay:new': (data: { contentType: string; contentId: string; userId: string; newCount: number }) => void;
  'comment:new': (data: { contentType: string; contentId: string; comment: Comment }) => void;
  'primer:converted': (data: { primerId: string; propositionId: string }) => void;
  
  // Notifications
  'notification:new': (notification: NotificationResponse) => void;
  'auth:session-revoked': (data: { reason: string; message?: string; revokedAt: string }) => void;
  
  // User presence
  'user:online': (userId: string) => void;
  'user:offline': (userId: string) => void;
}

// ============================================
// JWT PAYLOAD
// ============================================

export interface JWTPayload {
  userId: string;
  tokenId?: string;
  email: string;
  username: string;
  role?: 'USER' | 'SUPERUSER';
  iat?: number;
  exp?: number;
}

// ============================================
// EXPRESS EXTENSIONS
// ============================================

declare global {
  namespace Express {
    interface User extends JWTPayload {}
    interface Request {
      user?: JWTPayload;
      file?: Express.Multer.File;
      files?: Express.Multer.File[];
    }
  }
}
