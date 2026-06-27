import { User } from '@prisma/client';
import config from '../config/index.js';
import { SafeUser } from '../types/index.js';

// Remove sensitive fields from user object
const fallbackUser = (): SafeUser => ({
  id: '',
  email: '',
  username: 'unknown',
  displayName: 'Unknown',
  avatar: null,
  coverImage: null,
  bio: null,
  location: null,
  timeZone: null,
  website: null,
  isVerified: false,
  isPrivate: false,
  emailVerified: false,
  identityVerificationStatus: 'NOT_STARTED',
  identityVerifiedAt: null,
  identityReviewRequiredAt: null,
  role: 'USER',
  suspendedAt: null,
  createdAt: new Date(0),
});

export const makeAnonymousUser = (overrides: Partial<SafeUser> = {}): SafeUser => ({
  id: 'anonymous',
  email: '',
  username: 'anonymous',
  displayName: 'Anonymous',
  avatar: null,
  coverImage: null,
  bio: null,
  location: null,
  timeZone: null,
  website: null,
  isVerified: false,
  isPrivate: false,
  emailVerified: false,
  identityVerificationStatus: 'NOT_STARTED',
  identityVerifiedAt: null,
  identityReviewRequiredAt: null,
  role: 'USER',
  suspendedAt: null,
  createdAt: new Date(0),
  ...overrides,
});

export const sanitizeUser = (user: User | null | undefined): SafeUser => {
  if (!user) return fallbackUser();
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    avatar: user.avatar,
    coverImage: user.coverImage,
    bio: user.bio,
    location: user.location,
    timeZone: (user as any).timeZone ?? null,
    website: user.website,
    isVerified: user.isVerified,
    isPrivate: user.isPrivate,
    emailVerified: (user as any).emailVerified ?? false,
    identityVerificationStatus: (user as any).identityVerificationStatus ?? 'NOT_STARTED',
    identityVerifiedAt: (user as any).identityVerifiedAt ?? null,
    identityReviewRequiredAt: (user as any).identityReviewRequiredAt ?? null,
    role: (user as any).role ?? 'USER',
    suspendedAt: (user as any).suspendedAt ?? null,
    createdAt: user.createdAt,
  };
};

export const isSuperuser = (user?: { role?: string | null } | null): boolean =>
  user?.role === 'SUPERUSER';

export const getSuperuserAvatar = (context: 'standard' | 'sponsored'): string | null => {
  if (context === 'sponsored') {
    return config.superuser.sponsoredAvatar || null;
  }
  return config.superuser.standardAvatar || null;
};

export const applyAvatarOverride = (user: SafeUser, avatar?: string | null): SafeUser => ({
  ...user,
  avatar: avatar ?? user.avatar,
});

export const sanitizeUserWithContext = (
  user: User | null | undefined,
  context: 'standard' | 'sponsored' = 'standard'
): SafeUser => {
  const base = sanitizeUser(user);
  if (!isSuperuser(user)) return base;
  return applyAvatarOverride(base, getSuperuserAvatar(context));
};

// Extract hashtags from content
export const extractHashtags = (content: string): string[] => {
  const regex = /#(\w+)/g;
  const matches = content.match(regex);
  if (!matches) return [];
  return [...new Set(matches.map(tag => tag.slice(1).toLowerCase()))];
};

// Extract mentions from content
export const extractMentions = (content: string): string[] => {
  const regex = /@(\w+)/g;
  const matches = content.match(regex);
  if (!matches) return [];
  return [...new Set(matches.map(mention => mention.slice(1).toLowerCase()))];
};

// Generate random invite code
export const generateInviteCode = (): string => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let code = '';
  for (let i = 0; i < 10; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};

// Calculate percentage
export const calculatePercentage = (value: number, total: number): number => {
  if (total === 0) return 0;
  return Math.round((value / total) * 100 * 100) / 100;
};

// Parse pagination parameters
export const parsePagination = (
  page?: string | number,
  limit?: string | number,
  defaultLimit: number = 20,
  maxLimit: number = 100
): { skip: number; take: number; page: number; limit: number } => {
  const parsedPage = Math.max(1, parseInt(String(page || '1'), 10));
  const parsedLimit = Math.min(maxLimit, Math.max(1, parseInt(String(limit || defaultLimit), 10)));
  
  return {
    skip: (parsedPage - 1) * parsedLimit,
    take: parsedLimit,
    page: parsedPage,
    limit: parsedLimit,
  };
};

// Create pagination metadata
export const createPaginationMeta = (
  total: number,
  page: number,
  limit: number
) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
  hasMore: page * limit < total,
});

// Format relative time
export const formatRelativeTime = (date: Date): string => {
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);

  if (years > 0) return `${years}y`;
  if (months > 0) return `${months}mo`;
  if (weeks > 0) return `${weeks}w`;
  if (days > 0) return `${days}d`;
  if (hours > 0) return `${hours}h`;
  if (minutes > 0) return `${minutes}m`;
  return `${seconds}s`;
};

// Validate email format
export const isValidEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

// Validate username format
export const isValidUsername = (username: string): boolean => {
  // 3-30 characters, alphanumeric and underscores only
  const usernameRegex = /^[a-zA-Z0-9_]{3,30}$/;
  return usernameRegex.test(username);
};

// Generate slug from text
export const generateSlug = (text: string): string => {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim();
};

// Async error wrapper
export const asyncHandler = (fn: Function) => {
  return (req: any, res: any, next: any) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// API response helpers
export class ApiResponse {
  static success<T>(data: T, message: string = 'Success') {
    return {
      success: true,
      message,
      data,
    };
  }

  static error(message: string, errors?: any) {
    return {
      success: false,
      message,
      errors,
    };
  }

  static paginated<T>(data: T[], pagination: ReturnType<typeof createPaginationMeta>, message: string = 'Success') {
    return {
      success: true,
      message,
      data,
      pagination,
    };
  }
}

// Custom error class
export class AppError extends Error {
  statusCode: number;
  isOperational: boolean;
  code?: string;
  details?: any;

  constructor(message: string, statusCode: number = 500, code?: string, details?: any) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    this.code = code;
    this.details = details;

    Error.captureStackTrace(this, this.constructor);
  }
}
