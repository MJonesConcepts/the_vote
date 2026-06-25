import { Request, Response, NextFunction } from 'express';
import { z, ZodSchema } from 'zod';

// Generic validation middleware
export const validate = (schema: ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      schema.parse({
        body: req.body,
        query: req.query,
        params: req.params,
      });
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: 'Validation error',
          errors: error.issues.map((e) => ({
            field: e.path.join('.'),
            message: e.message,
          })),
        });
        return;
      }
      next(error);
    }
  };
};

// ============================================
// VALIDATION SCHEMAS
// ============================================

// ID validation: accepts current cuid/cuid2/uuid-like IDs plus legacy 24-character hex IDs from imported data.
const objectId = z.string().min(10).max(36).regex(/^[a-zA-Z0-9_-]+$/, 'Invalid ID format');

// Media URLs must be real URLs (http/https) and must not be inline data: URLs.
// data: URLs can be huge (base64 payloads) and will break feeds/UIs.
const mediaUrl = z
  .string()
  .url('Invalid media URL')
  .refine((u) => !u.trim().toLowerCase().startsWith('data:'), {
    message: 'Inline data: URLs are not allowed',
  });

// Auth schemas
export const registerSchema = z.object({
  body: z.object({
    email: z.string().email('Invalid email format'),
    username: z
      .string()
      .min(3, 'Username must be at least 3 characters')
      .max(30, 'Username must be at most 30 characters')
      .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
    displayName: z
      .string()
      .min(1, 'Display name is required')
      .max(50, 'Display name must be at most 50 characters'),
    location: z
      .string()
      .min(2, 'Location is required')
      .max(100, 'Location must be at most 100 characters'),
    timeZone: z
      .string()
      .min(2, 'Time zone is required')
      .max(80, 'Time zone must be at most 80 characters'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    dateOfBirth: z.string().datetime().optional(),
  }),
});

export const loginSchema = z.object({
  body: z
    .object({
      emailOrUsername: z.string().optional(),
      email: z.string().email().optional(),
      password: z.string().min(1, "Password is required"),
    })
    .refine(
      (v) => Boolean(v.emailOrUsername || v.email),
      {
        message: "Email or username is required",
        path: ["emailOrUsername"],
      }
    ),
});



export const mobileDeviceRegistrationSchema = z.object({
  body: z.object({
    platform: z.enum(['android', 'ios']),
    deviceId: z.string().min(4).max(200),
    deviceName: z.string().max(120).optional(),
    appInstanceId: z.string().max(200).optional(),
    pushToken: z.string().min(10).max(4096).optional(),
    pushProvider: z.enum(['FCM', 'APNS']).optional(),
    attestationHash: z.string().max(256).optional(),
  }),
});

export const loginApprovalChallengeSchema = loginSchema;

export const loginApprovalResolutionSchema = z.object({
  body: z.object({
    deviceId: z.string().min(4).max(200).optional(),
  }),
});

export const refreshTokenSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1, 'Refresh token is required'),
  }),
});

export const verifyEmailSchema = z.object({
  body: z.object({
    token: z.string().min(1, "Verification token is required"),
  }),
});

export const resendVerificationSchema = z.object({
  body: z
    .object({
      email: z.string().email("Valid email is required").optional(),
      emailOrUsername: z.string().min(1, "Email or username is required").optional(),
    })
    .refine((value) => Boolean(value.email || value.emailOrUsername), {
      message: "Email or username is required",
      path: ["emailOrUsername"],
    }),
});

const zkidHex = z
  .string()
  .regex(/^0x[a-fA-F0-9]+$/, 'Expected a 0x-prefixed hex value')
  .min(10)
  .max(4096);

export const zkidEnrollmentChallengeSchema = z.object({
  body: z.object({
    deviceAttestation: z.string().min(10).max(10000),
    platform: z.enum(['android', 'ios']),
  }),
});

export const zkidEnrollmentSubmitSchema = z.object({
  body: z.object({
    setupToken: z.string().min(20).max(2048),
    nullifier: zkidHex,
    commitment: zkidHex,
    proof: z.unknown(),
    publicSignals: z.array(z.string()).min(1),
    nationality: z.string().length(2),
    region: z.string().min(1).max(120),
    helperData: zkidHex,
    challengeId: z.string().min(1).max(120),
  }),
});

export const zkidSessionChallengeSchema = z.object({
  body: z.object({
    nullifier: zkidHex,
  }),
});

export const zkidSessionVerifySchema = z.object({
  body: z.object({
    nullifier: zkidHex,
    proof: z.unknown(),
    publicSignals: z.array(z.string()).min(1),
    challengeId: z.string().min(1).max(120),
    timestamp: z.number().int().positive(),
  }),
});

export const zkidActivitySchema = z.object({
  body: z.object({
    lastActivityAt: z.number().int().positive(),
  }),
});

export const zkidDeviceCheckSchema = z.object({
  body: z.object({
    checkedAt: z.string().datetime().optional(),
    platform: z.enum(['android', 'ios']).optional(),
    supported: z.boolean(),
    isPhysicalDevice: z.boolean().optional(),
    hasCamera: z.boolean().optional(),
    hasBiometricHardware: z.boolean().optional(),
    hasBiometricEnrollment: z.boolean().optional(),
    attestationAvailable: z.boolean().optional(),
    attestationNonce: z.string().min(16).max(500).optional(),
    attestationToken: z.string().min(100).max(20000).optional(),
    reason: z.string().max(500).optional(),
    source: z.string().max(80).optional(),
  }),
});

// Post schemas
export const createPostSchema = z.object({
  body: z.object({
    content: z.string().min(1, 'Content is required').max(50000, 'Content too long'),
    mediaUrls: z.array(mediaUrl).optional(),
    mediaTypes: z.array(z.string()).optional(),
    visibility: z.enum(['PUBLIC', 'ASSOCIATES_ONLY', 'FOLLOWERS_ONLY', 'PRIVATE']).optional(),
    isAnonymous: z.boolean().optional(),
    postType: z.enum(['STANDARD', 'PUBLIC_SERVICE', 'SPONSORED']).optional(),
  }),
});

// Primer schemas
export const createPrimerSchema = z.object({
  body: z.object({
    title: z.string().min(5, 'Title must be at least 5 characters').max(200, 'Title too long'),
    content: z.string().min(20, 'Content must be at least 20 characters').max(200000, 'Content too long'),
    mediaUrls: z.array(mediaUrl).optional(),
    mediaTypes: z.array(z.string()).optional(),
    category: z.enum([
      'POLITICS', 'TECHNOLOGY', 'SCIENCE', 'HEALTH', 'EDUCATION',
      'ENVIRONMENT', 'ECONOMY', 'SOCIAL', 'ENTERTAINMENT', 'SPORTS',
      'LIFESTYLE', 'LOCAL', 'GLOBAL', 'OTHER'
    ]),
    tags: z.array(z.string()).optional(),
    options: z
      .array(z.string().min(1, 'Option cannot be empty'))
      .min(2, 'At least 2 options required')
      .max(10, 'Maximum 10 options allowed')
      .optional(),
    visibility: z.enum(['PUBLIC', 'ASSOCIATES_ONLY', 'FOLLOWERS_ONLY', 'PRIVATE']).optional(),
    isAnonymous: z.boolean().optional(),
    allowTextResponse: z.boolean().optional(),
  }),
});

// Proposition schemas
export const createPropositionSchema = z.object({
  body: z.object({
    title: z.string().min(5, 'Title must be at least 5 characters').max(200, 'Title too long'),
    content: z.string().min(20, 'Content must be at least 20 characters').max(200000, 'Content too long'),
    mediaUrls: z.array(mediaUrl).optional(),
    mediaTypes: z.array(z.string()).optional(),
    category: z.enum([
      'POLITICS', 'TECHNOLOGY', 'SCIENCE', 'HEALTH', 'EDUCATION',
      'ENVIRONMENT', 'ECONOMY', 'SOCIAL', 'ENTERTAINMENT', 'SPORTS',
      'LIFESTYLE', 'LOCAL', 'GLOBAL', 'OTHER'
    ]),
    tags: z.array(z.string()).optional(),
    options: z
      .array(z.string().min(1, 'Option cannot be empty'))
      .min(2, 'At least 2 options required')
      .max(10, 'Maximum 10 options allowed'),
    visibility: z.enum(['PUBLIC', 'ASSOCIATES_ONLY', 'FOLLOWERS_ONLY', 'PRIVATE']).optional(),
    isAnonymous: z.boolean().optional(),
    allowTextResponse: z.boolean().optional(),
    votingPeriodDays: z.number().min(1).max(30).optional(),
  }),
});

export const voteSchema = z.object({
  body: z.object({
    optionId: objectId,
    isAnonymous: z.boolean().optional(),
    textResponse: z.string().max(2000).optional(),
  }),
});

// Comment schema
export const createCommentSchema = z.object({
  body: z.object({
    content: z.string().min(1, 'Content is required').max(2000, 'Comment too long'),
    mediaUrls: z.array(mediaUrl).optional(),
    parentId: objectId.optional(),
    isAnonymous: z.boolean().optional(),
  }),
});

// Memo schema
export const sendMemoSchema = z.object({
  body: z.object({
    content: z.string().max(5000).optional(),
    mediaUrls: z.array(mediaUrl).optional(),
    mediaTypes: z.array(z.string()).optional(),
    memoType: z.enum(['TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'FILE', 'POLL', 'LOCATION', 'CONTACT', 'STICKER', 'CALL']).optional(),
    replyToId: objectId.optional(),
  }).refine(data => data.content || (data.mediaUrls && data.mediaUrls.length > 0), {
    message: 'Either content or media is required',
  }),
});

// Group schema
export const createGroupSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required').max(100, 'Name too long'),
    description: z.string().max(500).optional(),
    avatar: mediaUrl.optional(),
    isPublic: z.boolean().optional(),
    memberIds: z.array(objectId).optional(),
  }),
});

export const callTokenSchema = z.object({
  body: z.object({
    conversationId: objectId,
  }),
});

export const callInviteSchema = z.object({
  body: z.object({
    conversationId: objectId,
    toUserId: objectId,
    mode: z.enum(['voice', 'video']),
  }),
});

// Memo contact schemas
export const createMemoContactSchema = z.object({
  body: z
    .object({
      name: z.string().min(1, 'Name is required').max(120, 'Name too long'),
      email: z.string().email('Invalid email').optional().or(z.literal('')),
      phone: z.string().min(3).max(30).optional().or(z.literal('')),
      label: z.string().max(80).optional(),
    })
    .refine((data) => data.email || data.phone, {
      message: 'Email or phone is required',
      path: ['email'],
    }),
});

export const updateMemoContactSchema = z.object({
  params: z.object({
    id: objectId,
  }),
  body: z
    .object({
      name: z.string().min(1).max(120).optional(),
      email: z.string().email('Invalid email').optional().or(z.literal('')),
      phone: z.string().min(3).max(30).optional().or(z.literal('')),
      label: z.string().max(80).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field is required',
    })
    .refine((data) => data.email || data.phone || data.name || data.label, {
      message: 'At least one field is required',
    }),
});

// Admin notification schema
export const adminNotificationSchema = z.object({
  body: z
    .object({
      receiverId: objectId.optional(),
      receiverIds: z.array(objectId).optional(),
      broadcast: z.boolean().optional(),
      type: z.string().min(1).max(50).optional(),
      title: z.string().min(1).max(120),
      body: z.string().min(1).max(500),
      data: z.any().optional(),
    })
    .refine((data) => data.broadcast || data.receiverId || (data.receiverIds && data.receiverIds.length > 0), {
      message: 'receiverId, receiverIds, or broadcast is required',
      path: ['receiverId'],
    }),
});

// The Floor: Channel schema
export const createChannelSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Channel name is required').max(80, 'Channel name too long'),
    description: z.string().max(1000).optional(),
    avatar: mediaUrl.optional(),
  }),
});

// The Floor: Video schema
export const createVideoSchema = z.object({
  body: z.object({
    channelId: objectId,
    title: z.string().min(2, 'Title is required').max(200, 'Title too long'),
    description: z.string().max(5000).optional(),
    mediaUrl: z.string().url('Invalid media URL'),
    mediaType: z.string().min(1, 'Media type is required'),
    thumbnailUrl: z.string().url().optional(),
    durationSeconds: z.number().int().min(0).max(24 * 60 * 60).optional(),
    category: z.string().max(60).optional(),
    isPublic: z.boolean().optional(),
  }),
});

export const updateVideoSchema = z.object({
  body: z.object({
    title: z.string().min(2, 'Title is required').max(200, 'Title too long').optional(),
    description: z.string().max(5000).optional(),
    thumbnailUrl: z.string().url().optional(),
    category: z.string().max(60).optional(),
    isPublic: z.boolean().optional(),
  }),
});

// The Floor: Playlist schema
export const createPlaylistSchema = z.object({
  body: z.object({
    title: z.string().min(2, 'Title is required').max(120, 'Title too long'),
    description: z.string().max(1000).optional(),
    isPublic: z.boolean().optional(),
  }),
});

export const updatePlaylistSchema = z.object({
  body: z.object({
    title: z.string().min(2).max(120).optional(),
    description: z.string().max(1000).optional(),
    isPublic: z.boolean().optional(),
  }),
});

export const addPlaylistItemSchema = z.object({
  body: z.object({
    videoId: objectId,
  }),
});

export const reorderPlaylistSchema = z.object({
  body: z.object({
    itemIds: z.array(objectId).min(1),
  }),
});

// Story schema
export const createStorySchema = z.object({
  body: z.object({
    mediaUrl: z.string().url('Invalid media URL'),
    mediaType: z.string().min(1, 'Media type is required'),
    caption: z.string().max(500).optional(),
    visibility: z.enum(['PUBLIC', 'ASSOCIATES_ONLY', 'FOLLOWERS_ONLY', 'PRIVATE']).optional(),
  }),
});

// Ad post schema
export const createAdPostSchema = z.object({
  body: z.object({
    title: z.string().max(200, 'Title too long').optional(),
    content: z.string().min(1, 'Content is required').max(200000, 'Content too long'),
    mediaUrls: z.array(mediaUrl).optional(),
    mediaTypes: z.array(z.string()).optional(),
    linkUrl: z.string().url().optional(),
    visibility: z.enum(['PUBLIC', 'ASSOCIATES_ONLY', 'FOLLOWERS_ONLY', 'PRIVATE']).optional(),
    isAnonymous: z.boolean().optional(),
  }),
});

export const adPostEventSchema = z.object({
  params: z.object({
    id: objectId,
  }),
  body: z.object({
    type: z.enum(['VIEW', 'CLICK']),
  }),
});

export const adPostAnalyticsSchema = z.object({
  query: z.object({
    days: z.string().regex(/^\d+$/).optional(),
  }),
});

export const updateAdPostSchema = z.object({
  params: z.object({
    id: objectId,
  }),
  body: z.object({
    title: z.string().max(200, 'Title too long').optional(),
    content: z.string().min(1, 'Content is required').max(200000, 'Content too long').optional(),
    mediaUrls: z.array(mediaUrl).optional(),
    mediaTypes: z.array(z.string()).optional(),
    linkUrl: z.string().url().optional(),
    visibility: z.enum(['PUBLIC', 'ASSOCIATES_ONLY', 'FOLLOWERS_ONLY', 'PRIVATE']).optional(),
    isAnonymous: z.boolean().optional(),
  }),
});

// Profile update schema
export const updateProfileSchema = z.object({
  body: z.object({
    displayName: z.string().min(1).max(50).optional(),
    bio: z.string().max(500).optional(),
    location: z.string().max(100).optional(),
    website: z.string().url().optional().or(z.literal('')),
    avatar: z.string().url().optional(),
    coverImage: z.string().url().optional(),
    isPrivate: z.boolean().optional(),
    isAnonymousMode: z.boolean().optional(),
  }),
});

// Report schema
export const createReportSchema = z.object({
  body: z.object({
    contentType: z.enum(['user', 'post', 'primer', 'draft', 'proposition', 'comment', 'memo']).optional(),
    contentId: objectId.optional(),
    reportedUserId: objectId.optional(),
    reason: z.enum([
      'SPAM', 'HARASSMENT', 'HATE_SPEECH', 'VIOLENCE', 'NUDITY',
      'FALSE_INFORMATION', 'IMPERSONATION', 'COPYRIGHT', 'OTHER'
    ]),
    description: z.string().max(1000).optional(),
  }).refine(data => data.contentId || data.reportedUserId, {
    message: 'Either contentId or reportedUserId is required',
  }),
});

// Pagination params
export const paginationSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
  }),
});

// ID param
export const idParamSchema = z.object({
  params: z.object({
    id: objectId,
  }),
});

// Search schema
export const searchSchema = z.object({
  query: z.object({
    q: z.string().min(1, 'Search query is required'),
    type: z.enum(['all', 'users', 'posts', 'primers', 'drafts', 'propositions', 'hashtags']).optional(),
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
  }),
});
