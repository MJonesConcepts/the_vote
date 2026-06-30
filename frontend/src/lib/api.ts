/* frontend/src/lib/api.ts */
import { Capacitor, CapacitorHttp } from '@capacitor/core';
/* eslint-disable @typescript-eslint/no-explicit-any */

const DEFAULT_PROD_API_URL = "https://api.iswi.co.za/api/v1";
const DEFAULT_LOCAL_API_URL = "http://localhost:3001/api/v1";
const PROD_HOSTS = new Set(["home.iswi.co.za", "www.iswi.co.za", "iswi.co.za"]);

function isPrivateHost(hostname: string): boolean {
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1") {
    return true;
  }
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  const match = hostname.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (match) {
    const second = Number(match[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

function resolveApiUrl(): string {
  // Client runtime guard: never allow localhost API on production site hosts.
  if (typeof window !== "undefined") {
    const { hostname } = window.location;
    if (PROD_HOSTS.has(hostname)) return DEFAULT_PROD_API_URL;
  }

  const fromEnv = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (fromEnv) return fromEnv;

  // SSR/build-time fallback when NEXT_PUBLIC_API_URL is missing.
  if (typeof window === "undefined") return DEFAULT_PROD_API_URL;

  const { hostname, protocol } = window.location;
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1") {
    // Local production runs (`next build && next start`) do not use the dev rewrites.
    // In that mode, hit backend directly on :3001.
    if (process.env.NODE_ENV === "production" && protocol === "http:") {
      return DEFAULT_LOCAL_API_URL;
    }
    // In local dev we often run the frontend on https://...:3000 (dev-https.mjs),
    // but the backend is plain http://...:3001. Use same-origin and let Next
    // rewrites proxy /api/v1/* to the backend.
    return `${window.location.origin}/api/v1`;
  }
  if (isPrivateHost(hostname)) {
    // Same reasoning as above: keep everything on the https origin and proxy.
    return `${window.location.origin}/api/v1`;
  }

  // Generic fallback for non-local custom hosts.
  return `${window.location.protocol}//${window.location.host}/api/v1`;
}

export const API_URL = resolveApiUrl();


/* =====================================================
   Core Types
===================================================== */
export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext?: boolean;
  hasMore?: boolean;
}

export interface PaginatedResponse<T> {
  success: boolean;
  message?: string;
  data: T[];
  pagination: Pagination;
}

export class ApiError extends Error {
  status: number;
  body?: any;

  constructor(status: number, message: string, body?: any) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

/* =====================================================
   Token Helpers
===================================================== */
const ACCESS_TOKEN_KEY = "accessToken";
const REFRESH_TOKEN_KEY = "refreshToken";

export function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setTokens(accessToken?: string, refreshToken?: string) {
  if (typeof window === "undefined") return;
  if (accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

/* =====================================================
   Safe response helpers
===================================================== */
function safeJsonParse(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// Canonical backend: { success, data: { accessToken, refreshToken } }
function extractTokens(payload: any): { accessToken?: string; refreshToken?: string } {
  if (!payload) return {};
  const a1 = payload?.data?.accessToken;
  const r1 = payload?.data?.refreshToken;
  if (a1) return { accessToken: a1, refreshToken: r1 };

  const a2 = payload?.accessToken;
  const r2 = payload?.refreshToken;
  if (a2) return { accessToken: a2, refreshToken: r2 };

  const a3 = payload?.token;
  if (a3) return { accessToken: a3 };

  return {};
}

// normalize helpers (prevents ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œExpected array, got stringÃƒÂ¢Ã¢â€šÂ¬Ã‚Â)
function toStringArray(value: any): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((v) => String(v)).filter(Boolean);
  return [String(value)];
}

/* =====================================================
   Refresh + Fetch Wrapper (1 retry on 401)
===================================================== */
let refreshInFlight: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });

      const text = await res.text();
      const json = text ? safeJsonParse(text) : null;

      if (!res.ok || !json?.success) return false;

      const tokens = extractTokens(json);
      if (!tokens.accessToken) return false;

      setTokens(tokens.accessToken, tokens.refreshToken);
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const commaIndex = result.indexOf(",");
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new ApiError(0, "Unable to prepare evidence upload", { networkError: true }));
    reader.readAsDataURL(blob);
  });
}

function requestFormData<T>(endpoint: string, formData: FormData, retried = false): Promise<T> {
  if (typeof XMLHttpRequest === "undefined") {
    return fetchAPI<T>(endpoint, { method: "POST", body: formData });
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}${endpoint}`);
    xhr.timeout = 120000;

    const token = getToken();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.onload = async () => {
      const body = xhr.responseText ? safeJsonParse(xhr.responseText) : null;
      if (xhr.status === 401 && !retried) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          requestFormData<T>(endpoint, formData, true).then(resolve).catch(reject);
          return;
        }
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ApiError(
          xhr.status,
          body?.message || body?.error || body?.msg || `Upload failed (${xhr.status})`,
          body ?? { endpoint, rawText: xhr.responseText?.slice(0, 1000) || "" }
        ));
        return;
      }

      resolve(body as T);
    };

    xhr.onerror = () => reject(new ApiError(0, `Upload failed to reach the server (${endpoint})`, {
      endpoint,
      networkError: true,
    }));
    xhr.ontimeout = () => reject(new ApiError(0, `Upload timed out (${endpoint})`, {
      endpoint,
      networkError: true,
    }));
    xhr.onabort = () => reject(new ApiError(0, `Upload was aborted (${endpoint})`, {
      endpoint,
      networkError: true,
    }));

    xhr.send(formData);
  });
}

function normalizeNativeHttpBody(data: any) {
  if (typeof data === "string") return safeJsonParse(data) ?? data;
  return data;
}

async function nativePostJson<T>(endpoint: string, data: Record<string, any>, retried = false): Promise<T> {
  if (!Capacitor.isNativePlatform()) {
    throw new ApiError(0, "Native HTTP is not available", { endpoint, networkError: true });
  }

  let response;
  try {
    const token = getToken();
    response = await CapacitorHttp.post({
      url: `${API_URL}${endpoint}`,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      data,
      connectTimeout: 30000,
      readTimeout: 120000,
    });
  } catch (error: any) {
    const networkMessage = String(error?.message || "Native upload failed");
    throw new ApiError(0, `${networkMessage} (${endpoint})`, {
      endpoint,
      networkError: true,
      cause: networkMessage,
    });
  }

  const body = normalizeNativeHttpBody(response.data);
  if (response.status === 401 && !retried) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return nativePostJson<T>(endpoint, data, true);
  }

  if (response.status < 200 || response.status >= 300) {
    throw new ApiError(
      response.status,
      body?.message || body?.error || body?.msg || `Request failed (${response.status})`,
      body ?? { endpoint }
    );
  }

  return body as T;
}
export async function fetchAPI<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_URL}${endpoint}`;

  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;

  const makeHeaders = () => {
    const token = getToken();
    return {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    } as HeadersInit;
  };

  let res: Response;
  try {
    res = await fetch(url, { ...options, headers: makeHeaders() });
  } catch (error: any) {
    const networkMessage = String(error?.message || "Network request failed");
    throw new ApiError(0, `${networkMessage} (${endpoint})`, {
      endpoint,
      networkError: true,
      cause: networkMessage,
    });
  }

  // retry once if unauthorized
  if (res.status === 401) {
    const ok = await refreshAccessToken();
    if (ok) {
      try {
        res = await fetch(url, { ...options, headers: makeHeaders() });
      } catch (error: any) {
        const networkMessage = String(error?.message || "Network request failed");
        throw new ApiError(0, `${networkMessage} (${endpoint})`, {
          endpoint,
          networkError: true,
          cause: networkMessage,
        });
      }
    }
  }

  const text = await res.text();
  const body = text ? safeJsonParse(text) : null;

  if (!res.ok) {

    const message =
      body?.message ||
      body?.error ||
      body?.msg ||
      `Request failed (${res.status})`;

    throw new ApiError(
      res.status,
      message,
      body ?? {
        endpoint,
        rawText: text?.slice(0, 1000) || "",
      }
    );
  }

  // allow 204 / empty bodies
  return body as T;
}

/* =====================================================
   Domain Types
===================================================== */
export interface User {
  id: string;
  email?: string;
  username: string;
  displayName: string;
  avatar?: string;
  role?: "USER" | "SUPERUSER";
  isVerified?: boolean;
  isPrivate?: boolean;
  emailVerified?: boolean;
  identityVerificationStatus?: string | null;
  identityVerifiedAt?: string | null;
  identityReviewRequiredAt?: string | null;
  suspendedAt?: string | null;
  createdAt?: string;
  matrixUserId?: string;
  matrixDeviceId?: string;
  coverImage?: string | null;
  bio?: string | null;
  location?: string | null;
  timeZone?: string | null;
  website?: string | null;
}

export interface UserProfile extends User {
  followersCount?: number;
  followingCount?: number;
  postsCount?: number;
  propositionsCount?: number;
  votesCount?: number;
  associatesCount?: number;
  isFollowing?: boolean;
  isAssociatePending?: boolean;
  isBlocked?: boolean;
}

export interface ReportRequest {
  contentType?: 'user' | 'post' | 'primer' | 'proposition' | 'comment' | 'memo';
  contentId?: string;
  reportedUserId?: string;
  reason:
    | 'SPAM'
    | 'HARASSMENT'
    | 'HATE_SPEECH'
    | 'VIOLENCE'
    | 'NUDITY'
    | 'FALSE_INFORMATION'
    | 'IMPERSONATION'
    | 'COPYRIGHT'
    | 'OTHER';
  description?: string;
}

export interface Channel {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  description?: string | null;
  avatar?: string | null;
  createdAt?: string;
  updatedAt?: string;
  owner?: User;
  subscribersCount?: number;
  videosCount?: number;
  isSubscribed?: boolean;
  yayCount?: number;
  nayCount?: number;
  hasYayed?: boolean;
  hasNayed?: boolean;
}

export interface Video {
  id: string;
  channelId: string;
  uploaderId: string;
  title: string;
  description?: string | null;
  mediaUrl: string;
  mediaType: string;
  thumbnailUrl?: string | null;
  durationSeconds?: number | null;
  category?: string | null;
  viewCount?: number;
  isPublic?: boolean;
  createdAt?: string;
  updatedAt?: string;
  channel?: Channel;
  uploader?: User;
  yayCount?: number;
  nayCount?: number;
  hasYayed?: boolean;
  hasNayed?: boolean;
  hasFavorited?: boolean;
  commentCount?: number;
}

export interface PlaylistItem {
  id: string;
  playlistId: string;
  videoId: string;
  order: number;
  addedAt?: string;
  video?: Video;
}

export interface Playlist {
  id: string;
  ownerId: string;
  title: string;
  description?: string | null;
  isPublic?: boolean;
  createdAt?: string;
  updatedAt?: string;
  items?: PlaylistItem[];
  itemsCount?: number;
  coverVideo?: Video | null;
  owner?: User;
}

export interface Comment {
  id: string;
  content: string;
  createdAt: string;
  updatedAt?: string;
  isAnonymous?: boolean;
  yayCount?: number;
  nayCount?: number;
  replyCount?: number;
  hasYayed?: boolean;
  hasNayed?: boolean;
  parentId?: string | null;
  replies?: Comment[];
  author: {
    id: string;
    username: string;
    displayName: string;
    avatar?: string;
  };
}

export interface Post {
  id: string;
  content: string;
  createdAt: string;
  updatedAt?: string;
  author?: User;
  postType?: "STANDARD" | "PUBLIC_SERVICE" | "SPONSORED";
  isAnonymous?: boolean;
  visibility?: string;
  yayCount?: number;
  nayCount?: number;
  commentCount?: number;
  shareCount?: number;
  viewCount?: number;
  hasYayed?: boolean;
  hasNayed?: boolean;
  hasBookmarked?: boolean;
  mediaUrls?: string[];
  mediaTypes?: string[];
}

export interface AdPost {
  id: string;
  title?: string | null;
  content: string;
  createdAt: string;
  updatedAt?: string;
  author?: User;
  mediaUrls?: string[];
  mediaTypes?: string[];
  linkUrl?: string | null;
  visibility?: string;
  isAnonymous?: boolean;
  status?: "PENDING" | "APPROVED" | "REJECTED";
  approvedAt?: string | null;
  viewCount?: number;
  clickCount?: number;
}

export type PrimerStatus = "ACTIVE" | "ARCHIVED" | "EXPIRED" | "CLOSED";

export interface Primer {
  id: string;
  title: string;
  content: string;
  category: string;

  tags?: string[];
  mediaUrls?: string[];
  mediaTypes?: string[];
  coverImage?: string;
  options?: string[];

  visibility?: string;
  createdAt: string;
  updatedAt?: string;
  allowTextResponse?: boolean;
  yayThreshold?: number;

  author?: User;
  isAnonymous?: boolean;

  yayCount?: number;
  nayCount?: number;
  commentCount?: number;
  shareCount?: number;
  viewCount?: number;

  hasYayed?: boolean;
  hasNayed?: boolean;
  hasBookmarked?: boolean;

  // Backend returns this for feed/detail state.
  status: PrimerStatus;
  isArchived?: boolean;
  archivedAt?: string | null;
}

export type PropositionStatus = "DRAFT" | "VOTING" | "ENDED"| "CLOSED";

export type Proposition = {
  id: string;
  title: string;
  content: string;
  category: string;
  propositionCode?: string | null;
  allowTextResponse?: boolean;

  // Voting
  options?: VoteOption[];
  totalVotes?: number; 
  userVote?: PropositionUserVote | null;
  hasVoted?: boolean;
  userVoteOptionId?: string;

  // Anonymity
  isAnonymous?: boolean;

  // Meta + engagement
  tags?: string[];
  shareCount?: number;
  viewCount?: number;
  mediaUrls?: string[];
  mediaTypes?: string[];
  visibility?: string;

  createdAt: string;
  author?: User;

  yayCount?: number;
  nayCount?: number;
  commentCount?: number;

  status?: PropositionStatus;
  votingEndsAt?: string;

  // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Backend interaction flags (formatProposition returns these)
  hasYayed?: boolean;
  hasNayed?: boolean;
  hasBookmarked?: boolean;
  result?: boolean;
};
export interface PropositionDetail extends Proposition {
  status: PropositionStatus;
  votingEndsAt: string;
  options: VoteOption[];
  author: User;
  totalVotes: number;
  yayCount: number;
  nayCount: number;
  commentCount: number;
  viewCount: number;
}

export interface Notification {
  id: string;
  type: string;
  title?: string;
  body: string;
  createdAt: string;
  isRead: boolean;

  sender?: {
    id?: string;
    email?: string;
    username?: string;
    displayName?: string;
    avatar?: string;
    role?: "USER" | "SUPERUSER";
  };

  // backend returns nested "data": { requestId: ... }
  data?: {
    requestId?: string;
    [key: string]: any;
  };
}


export type MemoType =
  | "TEXT"
  | "IMAGE"
  | "VIDEO"
  | "AUDIO"
  | "FILE"
  | "POLL"
  | "LOCATION"
  | "CONTACT"
  | "STICKER"
  | "CALL";

export interface Memo {
  id: string;
  sender: User;
  content: string | null;
  mediaUrls: string[];
  mediaTypes: string[];
  memoType: MemoType;
  conversationId?: string | null;
  groupId?: string | null;
  replyTo?: Memo;
  isEdited?: boolean;
  isDeleted?: boolean;
  isRead?: boolean;
  isDelivered?: boolean;
  createdAt: string;
}

export type Draft = Primer;

export interface Conversation {
  id: string;
  otherUser: User;
  lastMemo?: Memo | null;
  unreadCount: number;
  lastMemoAt?: string;
}

export interface MemoContact {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  label?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CallPreflight {
  mode: "matrix-livekit" | "direct-livekit";
  ready: boolean;
  message: string;
  issues: string[];
  warnings: string[];
  config: {
    callsEnabled: boolean;
    livekitUrlConfigured: boolean;
    livekitKeyConfigured: boolean;
    livekitSecretConfigured: boolean;
    usingDefaultLivekitKey: boolean;
  };
}

export interface MemoGroup {
  id: string;
  name: string;
  avatar?: string | null;
  memberCount: number;
  role: string;
  lastMemo?: Memo | null;
  unreadCount: number;
  lastMemoAt?: string;
}

/* =====================================================
   AUTH (NO TOKENS OBJECT)
===================================================== */
export type AuthPayload = {
  user: User;
  accessToken: string;
  refreshToken: string;
};

export type RegisterPendingPayload = {
  pending: boolean;
  emailId?: string;
  verificationUrl?: string;
};

export type ResendVerificationPayload = {
  sent: boolean;
  emailId?: string;
  verificationUrl?: string;
};

export type RefreshPayload = {
  accessToken: string;
  refreshToken: string;
};

export type AuthOnboardingMode = "LEGACY_EMAIL" | "IDENTITY_REVIEW" | "IDENTITY_REVIEW_ZKID";

export type AuthOnboardingPolicy = {
  mode: AuthOnboardingMode;
  grandfatherExistingAuthorizedUsers: boolean;
  legacyAuthorizedBefore: string | null;
  updatedAt?: string;
  requiresIdentityReview: boolean;
  requiresZkid: boolean;
};
export type LoginPolicyPayload = {
  zkidRequired: boolean;
  zkidSetupRequired?: boolean;
  onboardingPolicy?: AuthOnboardingPolicy;
};

export type LoginApprovalChallengePayload = {
  id: string;
  status: string;
  expiresAt: string;
  createdAt?: string;
  approvedAt?: string | null;
  rejectedAt?: string | null;
  consumedAt?: string | null;
  delivery?: string;
  enrolledDeviceCount?: number;
};

export type ZkidSetupTokenPayload = {
  needsZkidSetup: boolean;
  email?: string;
  zkidSetupToken?: string;
};

export type VerifyEmailPayload = {
  email: string;
  needsIdentityVerification?: boolean;
  needsZkidSetup?: boolean;
  zkidSetupToken?: string;
};

export const auth = {
  onboardingPolicy: () => fetchAPI<ApiResponse<AuthOnboardingPolicy>>("/auth/onboarding-policy"),
  loginPolicy: (emailOrUsername: string) =>
    fetchAPI<ApiResponse<LoginPolicyPayload>>("/auth/login-policy", {
      method: "POST",
      body: JSON.stringify({ emailOrUsername }),
    }),

  login: (emailOrUsername: string, password: string) =>
    fetchAPI<ApiResponse<AuthPayload>>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ emailOrUsername, password }),
    }),

  zkidSetupToken: (emailOrUsername: string, password: string) =>
    fetchAPI<ApiResponse<ZkidSetupTokenPayload>>("/auth/zkid-setup-token", {
      method: "POST",
      body: JSON.stringify({ emailOrUsername, password }),
    }),

  currentZkidSetupToken: () =>
    fetchAPI<ApiResponse<ZkidSetupTokenPayload>>("/auth/me/zkid-setup-token", {
      method: "POST",
      body: JSON.stringify({}),
    }),
  loginApprovalStatus: (challengeId: string) =>
    fetchAPI<ApiResponse<LoginApprovalChallengePayload>>(`/auth/login-approval-challenges/${encodeURIComponent(challengeId)}`),

  approveLoginApproval: (challengeId: string) =>
    fetchAPI<ApiResponse<LoginApprovalChallengePayload>>(`/auth/login-approval-challenges/${encodeURIComponent(challengeId)}/approve`, {
      method: "POST",
      body: JSON.stringify({}),
    }),

  rejectLoginApproval: (challengeId: string) =>
    fetchAPI<ApiResponse<LoginApprovalChallengePayload>>(`/auth/login-approval-challenges/${encodeURIComponent(challengeId)}/reject`, {
      method: "POST",
      body: JSON.stringify({}),
    }),

  consumeLoginApproval: (challengeId: string) =>
    fetchAPI<ApiResponse<AuthPayload>>(`/auth/login-approval-challenges/${encodeURIComponent(challengeId)}/consume`, {
      method: "POST",
      body: JSON.stringify({}),
    }),

  register: (email: string, username: string, displayName: string, location: string, timeZone: string, password: string) =>
    fetchAPI<ApiResponse<RegisterPendingPayload>>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, username, displayName, location, timeZone, password }),
    }),

  verifyEmail: (token: string) =>
    fetchAPI<ApiResponse<VerifyEmailPayload>>("/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    }),

  resendVerification: (email: string) =>
    fetchAPI<ApiResponse<ResendVerificationPayload>>("/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ emailOrUsername: email }),
    }),

  me: () => fetchAPI<ApiResponse<User>>("/auth/me"),

  logout: () => fetchAPI<ApiResponse<null>>("/auth/logout", { method: "POST" }),

  changePassword: (currentPassword: string, newPassword: string) =>
    fetchAPI<ApiResponse<null>>("/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  deleteAccount: () =>
    fetchAPI<ApiResponse<null>>("/auth/account", { method: "DELETE" }),
};


export type IdentityEvidenceType = "ID_FRONT" | "ID_BACK" | "SELFIE_VIDEO_WITH_ID" | "ADDRESS_PROOF" | "ADDRESS_VOICE_VIDEO";

export type IdentityCaptureSession = {
  captureSessionId: string;
  challengeNonce: string;
  token: string;
  serverStartedAt: string;
  expiresAt: string;
  requiredTypes: IdentityEvidenceType[];
};

export type IdentityEvidence = {
  id: string;
  type: IdentityEvidenceType | string;
  sha256: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: string;
  uploadedAt: string;
  retentionDeleteAt?: string | null;
};

export type IdentityVouchToken = {
  id: string;
  targetEmail: string;
  status: string;
  expiresAt: string;
  redeemedAt?: string | null;
  revokedAt?: string | null;
  revokedReason?: string | null;
  createdAt: string;
  updatedAt: string;
  caseId?: string | null;
  token?: string;
  voucher?: Pick<User, "id" | "username" | "displayName" | "email"> & {
    verifiedRegion?: string | null;
    verifiedNationality?: string | null;
  } | null;
};
export type IdentityVerificationCase = {
  id: string;
  status: string;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  decisionReason?: string | null;
  expiresAt?: string | null;
  evidence?: IdentityEvidence[];
  vouchTokens?: IdentityVouchToken[];
  auditEvents?: {
    id: string;
    eventType: string;
    metadata?: any;
    createdAt: string;
    actor?: Pick<User, "id" | "username" | "displayName"> | null;
  }[];
  user?: User & {
    location?: string | null;
    region?: string | null;
    nationality?: string | null;
    dateOfBirth?: string | null;
    identityVerificationStatus?: string;
    ageVerified?: boolean;
    ageOver18?: boolean;
    regionVerified?: boolean;
    verifiedRegion?: string | null;
    verifiedNationality?: string | null;
  };
  _count?: { evidence?: number; auditEvents?: number };
};

export type IdentityVerificationSummary = {
  user: {
    id: string;
    emailVerified: boolean;
    identityVerificationStatus: string;
    identityVerifiedAt?: string | null;
    identityRejectedAt?: string | null;
    identityReviewRequiredAt?: string | null;
    ageVerified: boolean;
    ageOver18: boolean;
    regionVerified: boolean;
    verifiedRegion?: string | null;
    verifiedNationality?: string | null;
    role?: string | null;
  } | null;
  activeCase?: IdentityVerificationCase | null;
  canPassIdentityVerificationGate: boolean;
  canUseVoiceActions: boolean;
};

export type AdminIdentityVerificationList = {
  cases: IdentityVerificationCase[];
  pagination: Pagination;
};
export type AdminIdentityDecisionPayload = {
  decisionReason?: string;
  reason?: string;
  ageOver18?: boolean;
  ageRequirementMet?: boolean;
  ageStatus?: string;
  parentVerified?: boolean;
  verifiedRegion?: string;
  verifiedNationality?: string;
  reviewChecks?: Record<string, boolean>;
  issueFlags?: string[];
  otherIssue?: string;
};

export const identityVerification = {
  status: () => fetchAPI<ApiResponse<IdentityVerificationSummary>>("/identity-verification/status"),

  createCase: () => fetchAPI<ApiResponse<IdentityVerificationCase>>("/identity-verification/cases", { method: "POST" }),

  startCaptureSession: (caseId: string) =>
    fetchAPI<ApiResponse<IdentityCaptureSession>>(
      `/identity-verification/cases/${encodeURIComponent(caseId)}/capture-session`,
      { method: "POST" }
    ),

  uploadEvidence: async (
    caseId: string,
    type: IdentityEvidenceType,
    file: Blob,
    capture: {
      captureSessionToken: string;
      clientCapturedAt: string;
      captureStep?: string;
      clientTimezoneOffsetMinutes?: number;
      fileName?: string;
    }
  ) => {
    const fileName = capture.fileName || `${type.toLowerCase()}-${Date.now()}`;
    const formData = new FormData();
    formData.append("type", type);
    formData.append("captureSessionToken", capture.captureSessionToken);
    formData.append("clientCapturedAt", capture.clientCapturedAt);
    if (capture.captureStep) formData.append("captureStep", capture.captureStep);
    if (capture.clientTimezoneOffsetMinutes !== undefined) {
      formData.append("clientTimezoneOffsetMinutes", String(capture.clientTimezoneOffsetMinutes));
    }
    formData.append("evidence", file, fileName);

    const endpoint = `/identity-verification/cases/${encodeURIComponent(caseId)}/evidence`;
    try {
      return await requestFormData<ApiResponse<IdentityEvidence>>(endpoint, formData);
    } catch (error: any) {
      if (!(error instanceof ApiError) || error.status !== 0) throw error;
    }

    const evidenceBase64 = await blobToBase64(file);
    const endpointJson = `/identity-verification/cases/${encodeURIComponent(caseId)}/evidence-json`;
    const payload = {
      type,
      evidenceBase64,
      mimeType: file.type || "application/octet-stream",
      fileName,
      captureSessionToken: capture.captureSessionToken,
      clientCapturedAt: capture.clientCapturedAt,
      captureStep: capture.captureStep,
      clientTimezoneOffsetMinutes: capture.clientTimezoneOffsetMinutes,
    };

    if (Capacitor.isNativePlatform()) {
      return nativePostJson<ApiResponse<IdentityEvidence>>(endpointJson, payload);
    }

    return fetchAPI<ApiResponse<IdentityEvidence>>(endpointJson, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  submitCase: (caseId: string) =>
    fetchAPI<ApiResponse<Pick<IdentityVerificationCase, "id" | "status" | "submittedAt">>>(
      `/identity-verification/cases/${encodeURIComponent(caseId)}/submit`,
      { method: "POST" }
    ),

  listVouchTokens: () =>
    fetchAPI<ApiResponse<IdentityVouchToken[]>>("/identity-verification/vouch-tokens"),

  createVouchToken: (targetEmail: string) =>
    fetchAPI<ApiResponse<IdentityVouchToken>>("/identity-verification/vouch-tokens", {
      method: "POST",
      body: JSON.stringify({ targetEmail }),
    }),

  redeemVouchToken: (token: string) =>
    fetchAPI<ApiResponse<IdentityVouchToken>>("/identity-verification/vouch-tokens/redeem", {
      method: "POST",
      body: JSON.stringify({ token }),
    }),

  revokeVouchToken: (tokenId: string) =>
    fetchAPI<ApiResponse<IdentityVouchToken>>(`/identity-verification/vouch-tokens/${encodeURIComponent(tokenId)}`, {
      method: "DELETE",
    }),
};

export const adminIdentityVerification = {
  list: (status = "PENDING") =>
    fetchAPI<ApiResponse<AdminIdentityVerificationList>>(
      `/admin/identity-verifications?status=${encodeURIComponent(status)}`
    ),

  detail: (caseId: string) =>
    fetchAPI<ApiResponse<IdentityVerificationCase>>(`/admin/identity-verifications/${encodeURIComponent(caseId)}`),

  evidenceUrl: (caseId: string, evidenceId: string) =>
    `${API_URL}/admin/identity-verifications/${encodeURIComponent(caseId)}/evidence/${encodeURIComponent(evidenceId)}`,

  approve: (caseId: string, payload: AdminIdentityDecisionPayload) =>
    fetchAPI<ApiResponse<any>>(`/admin/identity-verifications/${encodeURIComponent(caseId)}/approve`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  reject: (caseId: string, payload: string | AdminIdentityDecisionPayload) =>
    fetchAPI<ApiResponse<any>>(`/admin/identity-verifications/${encodeURIComponent(caseId)}/reject`, {
      method: "POST",
      body: JSON.stringify(typeof payload === "string" ? { reason: payload } : payload),
    }),

  revoke: (caseId: string, reason: string) =>
    fetchAPI<ApiResponse<any>>(`/admin/identity-verifications/${encodeURIComponent(caseId)}/revoke`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
};
export type AdminUserDeleteReadiness = {
  user: Pick<User, "id" | "email" | "username" | "role">;
  canDelete: boolean;
  blockers: string[];
  interactionCounts: Record<string, number>;
};

export type AdminUserDeleteResult = {
  deletedUser: Pick<User, "id" | "email" | "username" | "role">;
  deleted: boolean;
  reusableEmail: string;
  reusableUsername: string;
};

export type AdminUserSuspensionResult = {
  user: Pick<User, "id" | "email" | "username" | "role" | "suspendedAt"> & {
    suspensionReason?: string | null;
    suspensionExplanation?: string | null;
    suspensionEmailSentAt?: string | null;
  };
  reasonLabel: string;
  emailSent: boolean;
};

export const adminAuthOnboardingPolicy = {
  get: () => fetchAPI<ApiResponse<AuthOnboardingPolicy>>("/admin/auth-onboarding-policy"),
  update: (payload: Pick<AuthOnboardingPolicy, "mode" | "grandfatherExistingAuthorizedUsers" | "legacyAuthorizedBefore">) =>
    fetchAPI<ApiResponse<AuthOnboardingPolicy>>("/admin/auth-onboarding-policy", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
};
export const adminSuspensionReasons = [
  { key: "INAPPROPRIATE_LANGUAGE", label: "Inappropriate language or hate speech" },
  { key: "HARASSMENT_BULLYING", label: "Harassment or bullying" },
  { key: "THREATS_VIOLENCE", label: "Threats, violence, or incitement" },
  { key: "PRIVACY_DOXXING", label: "Privacy violation or doxxing" },
  { key: "IMPERSONATION_DECEPTIVE_IDENTITY", label: "Impersonation or deceptive identity" },
  { key: "SPAM_PLATFORM_MANIPULATION", label: "Spam or platform manipulation" },
  { key: "SCAMS_FRAUD", label: "Scams, fraud, or deceptive practices" },
  { key: "SECURITY_ABUSE", label: "Security abuse, phishing, or malware" },
  { key: "SEXUAL_EXPLOITATION", label: "Sexual exploitation or non-consensual intimate content" },
  { key: "MINOR_SAFETY", label: "Minor safety violation" },
  { key: "MISINFORMATION_CIVIC_HARM", label: "Harmful misinformation or civic manipulation" },
  { key: "ILLEGAL_REGULATED_ACTIVITY", label: "Illegal or regulated activity" },
  { key: "IP_COPYRIGHT_ABUSE", label: "Copyright, trademark, or intellectual property abuse" },
  { key: "OTHER", label: "Other" },
] as const;

export type AdminSuspensionReasonKey = (typeof adminSuspensionReasons)[number]["key"];
export const adminUsers = {
  deleteReadiness: (identifier: string) =>
    fetchAPI<ApiResponse<AdminUserDeleteReadiness>>(
      `/admin/users/${encodeURIComponent(identifier)}/delete-readiness`
    ),

  deleteReusableTestUser: (identifier: string) =>
    fetchAPI<ApiResponse<AdminUserDeleteResult>>(`/admin/users/${encodeURIComponent(identifier)}`, {
      method: "DELETE",
    }),

  suspend: (identifier: string, payload: { reasonKey: AdminSuspensionReasonKey; otherReason?: string; clerkNote?: string }) =>
    fetchAPI<ApiResponse<AdminUserSuspensionResult>>(`/admin/users/${encodeURIComponent(identifier)}/suspend`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

/* =====================================================
   COMMUNITIES
===================================================== */
export interface Community {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  avatar?: string | null;
  coverImage?: string | null;
  rules?: string | null;
  isPublic: boolean;
  inviteCode?: string | null;
  memberCount: number;
  primerSuperuserId?: string | null;
  requiresApproval?: boolean;
  minAge?: number | null;
  maxAge?: number | null;
  allowedNationalities?: string[];
  allowedRegions?: string[];
  createdAt: string;
  creator: { id: string; username: string; displayName?: string | null; avatar?: string | null };
  role?: string | null;
  isMember?: boolean;
  membershipStatus?: string | null;
  hasPrimerSuperuser?: boolean;
  primerSuperuser?: { id: string; username: string; displayName?: string | null; avatar?: string | null } | null;
}

export interface CommunityMember {
  id: string;
  userId: string;
  role: string;
  status?: string;
  joinedAt: string;
  user: { id: string; username: string; displayName?: string | null; avatar?: string | null };
}

export interface CommunityPost {
  id: string;
  content: string;
  mediaUrls: string[];
  mediaTypes: string[];
  communityId: string;
  createdAt: string;
  author: { id: string; username: string; displayName?: string | null; avatar?: string | null };
  _count: { yays: number; nays: number; comments: number };
  hasYayed?: boolean;
  hasNayed?: boolean;
}

export interface CommunityDraft {
  id: string;
  title?: string | null;
  content: string;
  mediaUrls?: string[];
  mediaTypes?: string[];
  category?: string | null;
  tags?: string[];
  options: unknown;
  allowTextResponse: boolean;
  isAnonymous?: boolean;
  status: string;
  isArchived?: boolean;
  communityId: string;
  createdAt: string;
  author: { id: string; username: string; displayName?: string | null; avatar?: string | null; isVerified?: boolean };
  _count: { yays: number; nays: number; comments?: number };
  hasYayed?: boolean;
  hasNayed?: boolean;
}

export interface CommunityPrimer {
  id: string;
  title?: string | null;
  content: string;
  mediaUrls?: string[];
  mediaTypes?: string[];
  category?: string | null;
  tags?: string[];
  options: unknown;
  allowTextResponse: boolean;
  isAnonymous?: boolean;
  status: string;
  isArchived?: boolean;
  communityId: string;
  createdAt: string;
  author: { id: string; username: string; displayName?: string | null; avatar?: string | null; isVerified?: boolean };
  _count: { yays: number; nays: number; comments?: number };
  hasYayed?: boolean;
  hasNayed?: boolean;
}

export interface CommunityProposition {
  id: string;
  propositionCode?: string | null;
  title: string;
  content: string;
  status: string;
  votingEndsAt?: string | null;
  communityId: string;
  createdAt: string;
  author: { id: string; username: string; displayName?: string | null; avatar?: string | null };
  options: { id: string; text: string; order: number; voteCount: number; percentage: number }[];
  _count: { votes: number; yays?: number; nays?: number; comments: number };
  hasVoted?: boolean;
  hasYayed?: boolean;
  hasNayed?: boolean;
  userVoteOptionId?: string;
  userVote?: { optionId: string; isAnonymous: boolean } | null;
}

export const communities = {
  list: (page = 1, limit = 20) =>
    fetchAPI<PaginatedResponse<Community>>(`/communities?page=${page}&limit=${limit}`),

  getMine: () =>
    fetchAPI<ApiResponse<Community[]>>("/communities/my"),

  getById: (id: string) =>
    fetchAPI<ApiResponse<Community>>(`/communities/${encodeURIComponent(id)}`),

  create: (data: { name: string; description?: string; isPublic?: boolean; rules?: string }) =>
    fetchAPI<ApiResponse<Community>>("/communities", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<{ name: string; description: string; isPublic: boolean; rules: string; avatar: string; coverImage: string; requiresApproval: boolean; minAge: number | null; maxAge: number | null; allowedNationalities: string[]; allowedRegions: string[] }>) =>
    fetchAPI<ApiResponse<Community>>(`/communities/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  inviteUsers: (id: string, userIds: string[]) =>
    fetchAPI<ApiResponse<{ invited: number }>>(`/communities/${encodeURIComponent(id)}/invite`, {
      method: 'POST',
      body: JSON.stringify({ userIds }),
    }),

  uploadCover: (id: string, file: File) => {
    const form = new FormData();
    form.append('coverImage', file);
    return fetchAPI<ApiResponse<Community>>(`/communities/${encodeURIComponent(id)}/cover`, {
      method: 'POST',
      body: form,
    });
  },

  join: (id: string, inviteCode?: string) =>
    fetchAPI<ApiResponse<{ status?: string }>>(`/communities/${encodeURIComponent(id)}/join`, {
      method: "POST",
      body: JSON.stringify({ inviteCode }),
    }),

  leave: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/communities/${encodeURIComponent(id)}/join`, { method: "DELETE" }),

  getMembers: (id: string, page = 1) =>
    fetchAPI<PaginatedResponse<CommunityMember>>(`/communities/${encodeURIComponent(id)}/members?page=${page}`),

  updateMemberStatus: (id: string, userId: string, status: string) =>
    fetchAPI<ApiResponse<null>>(`/communities/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),

  updateMemberRole: (id: string, userId: string, role: string) =>
    fetchAPI<ApiResponse<Community>>(`/communities/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),

  updatePrimerSuperuser: (id: string, userId: string | null) =>
    fetchAPI<ApiResponse<Community>>(`/communities/${encodeURIComponent(id)}/primer-superuser`, {
      method: "PATCH",
      body: JSON.stringify({ userId }),
    }),

  updateClerk: (id: string, userId: string | null) =>
    communities.updatePrimerSuperuser(id, userId),

  getPosts: (id: string, page = 1) =>
    fetchAPI<PaginatedResponse<CommunityPost>>(`/communities/${encodeURIComponent(id)}/posts?page=${page}`),

  createPost: (id: string, data: { content: string; mediaUrls?: string[]; mediaTypes?: string[] }) =>
    fetchAPI<ApiResponse<CommunityPost>>(`/communities/${encodeURIComponent(id)}/posts`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getPrimers: (id: string, page = 1) =>
    fetchAPI<PaginatedResponse<CommunityPrimer>>(`/communities/${encodeURIComponent(id)}/primers?page=${page}`),

  createPrimer: (id: string, data: { title?: string; content: string; options?: string[]; allowTextResponse?: boolean; category?: string; tags?: string[]; mediaUrls?: string[]; mediaTypes?: string[]; isAnonymous?: boolean }) =>
    fetchAPI<ApiResponse<CommunityPrimer>>(`/communities/${encodeURIComponent(id)}/primers`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getDrafts: (id: string, page = 1) =>
    fetchAPI<PaginatedResponse<CommunityDraft>>(`/communities/${encodeURIComponent(id)}/drafts?page=${page}`),

  createDraft: (id: string, data: { title?: string; content: string; options?: string[]; allowTextResponse?: boolean }) =>
    fetchAPI<ApiResponse<CommunityDraft>>(`/communities/${encodeURIComponent(id)}/drafts`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  promoteDraft: (id: string, draftId: string) =>
    fetchAPI<ApiResponse<CommunityProposition>>(`/communities/${encodeURIComponent(id)}/drafts/${encodeURIComponent(draftId)}/promote`, { method: "POST" }),

  getPropositions: (id: string, page = 1) =>
    fetchAPI<PaginatedResponse<CommunityProposition>>(`/communities/${encodeURIComponent(id)}/propositions?page=${page}`),
};

/* =====================================================
   USERS
===================================================== */
export const users = {
  getById: (id: string) =>
    fetchAPI<ApiResponse<UserProfile>>(`/users/${encodeURIComponent(id)}`),

  getByUsername: (username: string) =>
    fetchAPI<ApiResponse<UserProfile>>(
      `/users/username/${encodeURIComponent(username)}`
    ),

  getFollowers: (id: string, page = 1, limit = 50) =>
    fetchAPI<PaginatedResponse<User>>(
      `/users/${encodeURIComponent(id)}/followers?page=${page}&limit=${limit}`
    ),

  getFollowing: (id: string, page = 1, limit = 50) =>
    fetchAPI<PaginatedResponse<User>>(
      `/users/${encodeURIComponent(id)}/following?page=${page}&limit=${limit}`
    ),

  getByMatrixUserId: (matrixUserId: string) =>
    fetchAPI<ApiResponse<UserProfile>>(
      `/users/matrix/${encodeURIComponent(matrixUserId)}`
    ),

  updateProfile: (payload: Partial<User>) =>
    fetchAPI<ApiResponse<User>>(`/users/profile`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  uploadAvatar: (file: File, fieldName: string = "avatar") => {
    const form = new FormData();
    form.append(fieldName, file);

    return fetchAPI<ApiResponse<User>>(`/users/profile/avatar`, {
      method: "POST",
      body: form,
    });
  },

  uploadCoverImage: (file: File, fieldName: string = "coverImage") => {
    const form = new FormData();
    form.append(fieldName, file);

    return fetchAPI<ApiResponse<User>>(`/users/profile/cover`, {
      method: "POST",
      body: form,
    });
  },

  removeAvatar: () =>
    fetchAPI<ApiResponse<User>>(`/users/profile/avatar`, {
      method: "DELETE",
    }),

  follow: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/users/${encodeURIComponent(id)}/follow`, {
      method: "POST",
    }),

  unfollow: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/users/${encodeURIComponent(id)}/follow`, {
      method: "DELETE",
    }),

  sendAssociateRequest: (userId: string) =>
    fetchAPI<ApiResponse<null>>(`/users/${encodeURIComponent(userId)}/associate`, {
      method: "POST",
    }),

  acceptAssociateRequest: (requestId: string) =>
    fetchAPI<ApiResponse<null>>(
      `/users/associate/${encodeURIComponent(requestId)}/accept`,
      { method: "POST" }
    ),

  rejectAssociateRequest: (requestId: string) =>
    fetchAPI<ApiResponse<null>>(
      `/users/associate/${encodeURIComponent(requestId)}/reject`,
      { method: "POST" }
    ),

  removeAssociate: (userId: string) =>
    fetchAPI<ApiResponse<null>>(`/users/${encodeURIComponent(userId)}/associate`, {
      method: "DELETE",
    }),

  getPendingAssociateRequests: () =>
    fetchAPI<ApiResponse<any[]>>(`/users/associate/pending`),

  getSentAssociateRequests: () =>
    fetchAPI<ApiResponse<any[]>>(`/users/associate/sent`),

  getAssociates: (userId: string, page = 1, limit = 100) =>
    fetchAPI<PaginatedResponse<User>>(
      `/users/${encodeURIComponent(userId)}/associates?page=${page}&limit=${limit}`
    ),

  getSuggested: (limit = 10) =>
    fetchAPI<ApiResponse<User[]>>(`/users/suggested/list?limit=${limit}`),

  search: (q: string, page = 1, limit = 20) =>
    fetchAPI<PaginatedResponse<User>>(
      `/users/search/query?q=${encodeURIComponent(q)}&page=${page}&limit=${limit}`
    ),

  // backward compat
  acceptAssociate: (requestId: string) =>
    fetchAPI<ApiResponse<null>>(
      `/users/associate/${encodeURIComponent(requestId)}/accept`,
      { method: "POST" }
    ),

  rejectAssociate: (requestId: string) =>
    fetchAPI<ApiResponse<null>>(
      `/users/associate/${encodeURIComponent(requestId)}/reject`,
      { method: "POST" }
    ),

  block: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/users/${encodeURIComponent(id)}/block`, {
      method: "POST",
    }),

  unblock: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/users/${encodeURIComponent(id)}/block`, {
      method: "DELETE",
    }),
};

export const reports = {
  create: (payload: ReportRequest) =>
    fetchAPI<ApiResponse<any>>('/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};


/* =====================================================
   MEMOS
===================================================== */
export const memos = {
  getConversations: (page = 1, limit = 100) =>
    fetchAPI<PaginatedResponse<Conversation>>(
      `/memos/conversations?page=${page}&limit=${limit}`
    ),

  uploadMedia: (files: File[]) => {
    const form = new FormData();
    files.forEach((file) => form.append("files", file));
    return fetchAPI<ApiResponse<{ mediaUrls: string[]; mediaTypes: string[] }>>("/memos/media", {
      method: "POST",
      body: form,
    });
  },

  getCallToken: (() => {
    const inFlight = new Map<
      string,
      Promise<
        ApiResponse<{
          url: string;
          token: string;
          roomId: string;
        }>
      >
    >();
    const rateLimitedUntil = new Map<string, number>();
    let globalRateLimitedUntil = 0;
    const isValidId = (id: string) => /^[a-zA-Z0-9_-]{10,}$/.test(id);

    return async (conversationId: string) => {
      const id = String(conversationId || "").trim();
      if (!isValidId(id)) {
        throw new ApiError(400, "Invalid conversation for call setup");
      }

      const blockedUntil = rateLimitedUntil.get(id) || 0;
      if (Date.now() < blockedUntil) {
        throw new ApiError(429, "Call setup is rate limited. Please wait a few seconds.");
      }
      if (Date.now() < globalRateLimitedUntil) {
        throw new ApiError(429, "Call setup is rate limited. Please wait a few seconds.");
      }

      const existing = inFlight.get(id);
      if (existing) return existing;

      const request = fetchAPI<
        ApiResponse<{
          url: string;
          token: string;
          roomId: string;
        }>
      >(`/memos/call-token`, {
        method: "POST",
        body: JSON.stringify({ conversationId: id }),
      })
        .catch((error) => {
          if (error instanceof ApiError && error.status === 429) {
            const until = Date.now() + 30_000;
            rateLimitedUntil.set(id, until);
            globalRateLimitedUntil = until;
          }
          throw error;
        })
        .finally(() => {
          inFlight.delete(id);
        });

      inFlight.set(id, request);
      return request;
    };
  })(),

  getCallPreflight: () =>
    fetchAPI<ApiResponse<CallPreflight>>(`/memos/call-preflight`),

  sendCallInvite: (payload: {
    conversationId: string;
    toUserId: string;
    mode: "voice" | "video";
  }) =>
    fetchAPI<ApiResponse<{ deliveredRealtime: boolean }>>(`/memos/call-invite`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  startConversation: (userId: string) =>
    fetchAPI<ApiResponse<{ conversationId: string }>>(
      `/memos/conversations/${encodeURIComponent(userId)}`,
      { method: "POST" }
    ),

  getMemos: (conversationId: string, page = 1, limit = 50) =>
    fetchAPI<PaginatedResponse<Memo>>(
      `/memos/conversations/${encodeURIComponent(conversationId)}/memos?page=${page}&limit=${limit}`
    ),

  sendMemo: (
    conversationId: string,
    payload: {
      content?: string;
      mediaUrls?: string[];
      mediaTypes?: string[];
      memoType?: MemoType;
      replyToId?: string;
    }
  ) =>
    fetchAPI<ApiResponse<Memo>>(
      `/memos/conversations/${encodeURIComponent(conversationId)}/memos`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  getGroups: (page = 1, limit = 100) =>
    fetchAPI<PaginatedResponse<MemoGroup>>(
      `/memos/groups?page=${page}&limit=${limit}`
    ),

  getGroupMemos: (groupId: string, page = 1, limit = 50) =>
    fetchAPI<PaginatedResponse<Memo>>(
      `/memos/groups/${encodeURIComponent(groupId)}/memos?page=${page}&limit=${limit}`
    ),

  sendGroupMemo: (
    groupId: string,
    payload: {
      content?: string;
      mediaUrls?: string[];
      mediaTypes?: string[];
      memoType?: MemoType;
      replyToId?: string;
    }
  ) =>
    fetchAPI<ApiResponse<Memo>>(
      `/memos/groups/${encodeURIComponent(groupId)}/memos`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  markRead: (memoId: string) =>
    fetchAPI<ApiResponse<null>>(`/memos/${encodeURIComponent(memoId)}/read`, {
      method: "POST",
    }),

  getContacts: (page = 1, limit = 100) =>
    fetchAPI<PaginatedResponse<MemoContact>>(
      `/memos/contacts?page=${page}&limit=${limit}`
    ),

  createContact: (payload: {
    name: string;
    email?: string;
    phone?: string;
    label?: string;
  }) =>
    fetchAPI<ApiResponse<MemoContact>>(`/memos/contacts`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateContact: (
    id: string,
    payload: {
      name?: string;
      email?: string;
      phone?: string;
      label?: string;
    }
  ) =>
    fetchAPI<ApiResponse<MemoContact>>(`/memos/contacts/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteContact: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/memos/contacts/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
};

/* =====================================================
   THE FLOOR
===================================================== */
export type CreateChannelPayload = {
  name: string;
  description?: string;
  avatar?: string;
};

export type CreateVideoPayload = {
  channelId: string;
  title: string;
  description?: string;
  mediaUrl: string;
  mediaType: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  category?: string;
  isPublic?: boolean;
};

export const channels = {
  create: (payload: CreateChannelPayload) =>
    fetchAPI<ApiResponse<Channel>>(`/channels`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  my: () => fetchAPI<ApiResponse<Channel[]>>(`/channels/my`),

  getById: (id: string) =>
    fetchAPI<ApiResponse<Channel>>(`/channels/${encodeURIComponent(id)}`),

  subscriptions: (limit = 20) =>
    fetchAPI<ApiResponse<Channel[]>>(`/channels/subscriptions?limit=${limit}`),

  getVideos: (id: string, page = 1, limit = 24) =>
    fetchAPI<PaginatedResponse<Video>>(
      `/channels/${encodeURIComponent(id)}/videos?page=${page}&limit=${limit}`
    ),

  subscribe: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/channels/${encodeURIComponent(id)}/subscribe`, {
      method: "POST",
    }),

  unsubscribe: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/channels/${encodeURIComponent(id)}/subscribe`, {
      method: "DELETE",
    }),

  yay: (id: string) =>
    fetchAPI<ApiResponse<{ yayCount: number; nayCount: number }>>(
      `/channels/${encodeURIComponent(id)}/yay`,
      { method: "POST" }
    ),

  removeYay: (id: string) =>
    fetchAPI<ApiResponse<{ yayCount: number; nayCount: number }>>(
      `/channels/${encodeURIComponent(id)}/yay`,
      { method: "DELETE" }
    ),

  nay: (id: string) =>
    fetchAPI<ApiResponse<{ yayCount: number; nayCount: number }>>(
      `/channels/${encodeURIComponent(id)}/nay`,
      { method: "POST" }
    ),

  removeNay: (id: string) =>
    fetchAPI<ApiResponse<{ yayCount: number; nayCount: number }>>(
      `/channels/${encodeURIComponent(id)}/nay`,
      { method: "DELETE" }
    ),

  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return fetchAPI<ApiResponse<{ url: string; mediaType: string }>>(`/channels/avatar`, {
      method: "POST",
      body: form,
    });
  },
};

export const videos = {
  create: (payload: CreateVideoPayload) =>
    fetchAPI<ApiResponse<Video>>(`/videos`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  list: (params?: { q?: string; category?: string; page?: number; limit?: number }) => {
    const searchParams = new URLSearchParams();
    if (params?.q) searchParams.set("q", params.q);
    if (params?.category) searchParams.set("category", params.category);
    if (params?.page) searchParams.set("page", String(params.page));
    if (params?.limit) searchParams.set("limit", String(params.limit));
    const qs = searchParams.toString();
    return fetchAPI<PaginatedResponse<Video>>(`/videos${qs ? `?${qs}` : ""}`);
  },

  getById: (id: string) =>
    fetchAPI<ApiResponse<Video>>(`/videos/${encodeURIComponent(id)}`),

  view: (id: string) =>
    fetchAPI<ApiResponse<{ viewCount: number }>>(`/videos/${encodeURIComponent(id)}/view`, {
      method: "POST",
    }),

  yay: (id: string) =>
    fetchAPI<ApiResponse<{ yayCount: number; nayCount: number }>>(
      `/videos/${encodeURIComponent(id)}/yay`,
      { method: "POST" }
    ),

  removeYay: (id: string) =>
    fetchAPI<ApiResponse<{ yayCount: number; nayCount: number }>>(
      `/videos/${encodeURIComponent(id)}/yay`,
      { method: "DELETE" }
    ),

  nay: (id: string) =>
    fetchAPI<ApiResponse<{ yayCount: number; nayCount: number }>>(
      `/videos/${encodeURIComponent(id)}/nay`,
      { method: "POST" }
    ),

  removeNay: (id: string) =>
    fetchAPI<ApiResponse<{ yayCount: number; nayCount: number }>>(
      `/videos/${encodeURIComponent(id)}/nay`,
      { method: "DELETE" }
    ),

  uploadVideo: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return fetchAPI<ApiResponse<{ url: string; mediaType: string }>>(`/videos/media`, {
      method: "POST",
      body: form,
    });
  },

  uploadThumbnail: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return fetchAPI<ApiResponse<{ url: string; mediaType: string }>>(`/videos/thumbnail`, {
      method: "POST",
      body: form,
    });
  },

  update: (id: string, payload: { title?: string; description?: string; thumbnailUrl?: string; category?: string; isPublic?: boolean }) =>
    fetchAPI<ApiResponse<Video>>(`/videos/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getComments: (id: string, page = 1, limit = 50) =>
    fetchAPI<PaginatedResponse<Comment>>(
      `/videos/${encodeURIComponent(id)}/comments?page=${page}&limit=${limit}`
    ),

  createComment: (id: string, content: string, parentId?: string) =>
    fetchAPI<ApiResponse<Comment>>(`/videos/${encodeURIComponent(id)}/comments`, {
      method: "POST",
      body: JSON.stringify({ content, parentId }),
    }),

  listFavorites: () => fetchAPI<ApiResponse<Video[]>>(`/videos/favorites`),

  favorite: (id: string) =>
    fetchAPI<ApiResponse<{ favorited: boolean }>>(`/videos/${encodeURIComponent(id)}/favorite`, {
      method: "POST",
    }),

  removeFavorite: (id: string) =>
    fetchAPI<ApiResponse<{ favorited: boolean }>>(`/videos/${encodeURIComponent(id)}/favorite`, {
      method: "DELETE",
    }),
};

export const comments = {
  getReplies: (id: string, page = 1, limit = 50) =>
    fetchAPI<PaginatedResponse<Comment>>(
      `/comments/${encodeURIComponent(id)}/replies?page=${page}&limit=${limit}`
    ),

  remove: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/comments/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  yay: (id: string) =>
    fetchAPI<ApiResponse<{ yayCount: number }>>(`/comments/${encodeURIComponent(id)}/yay`, {
      method: "POST",
    }),

  removeYay: (id: string) =>
    fetchAPI<ApiResponse<{ yayCount: number }>>(`/comments/${encodeURIComponent(id)}/yay`, {
      method: "DELETE",
    }),

  nay: (id: string) =>
    fetchAPI<ApiResponse<{ nayCount: number }>>(`/comments/${encodeURIComponent(id)}/nay`, {
      method: "POST",
    }),

  removeNay: (id: string) =>
    fetchAPI<ApiResponse<{ nayCount: number }>>(`/comments/${encodeURIComponent(id)}/nay`, {
      method: "DELETE",
    }),
};

/* =====================================================
   PLAYLISTS
===================================================== */

export const playlists = {
  listMine: () => fetchAPI<ApiResponse<Playlist[]>>(`/playlists`),

  listPublic: () => fetchAPI<ApiResponse<Playlist[]>>(`/playlists/public`),

  getById: (id: string) =>
    fetchAPI<ApiResponse<Playlist>>(`/playlists/${encodeURIComponent(id)}`),

  create: (payload: { title: string; description?: string; isPublic?: boolean }) =>
    fetchAPI<ApiResponse<Playlist>>(`/playlists`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  update: (id: string, payload: { title?: string; description?: string; isPublic?: boolean }) =>
    fetchAPI<ApiResponse<Playlist>>(`/playlists/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  remove: (id: string) =>
    fetchAPI<ApiResponse<{ deleted: boolean }>>(`/playlists/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  addItem: (playlistId: string, videoId: string) =>
    fetchAPI<ApiResponse<PlaylistItem>>(
      `/playlists/${encodeURIComponent(playlistId)}/items`,
      {
        method: "POST",
        body: JSON.stringify({ videoId }),
      }
    ),

  reorderItems: (playlistId: string, itemIds: string[]) =>
    fetchAPI<ApiResponse<{ reordered: boolean }>>(
      `/playlists/${encodeURIComponent(playlistId)}/items/reorder`,
      {
        method: "PATCH",
        body: JSON.stringify({ itemIds }),
      }
    ),

  removeItem: (itemId: string) =>
    fetchAPI<ApiResponse<{ deleted: boolean }>>(
      `/playlists/items/${encodeURIComponent(itemId)}`,
      { method: "DELETE" }
    ),
};

/* =====================================================
   PRIMERS
===================================================== */
export type CreatePrimerPayload = {
  title: string;
  content: string;
  category: string;
  tags?: string[] | string;
  mediaUrls?: string[] | string;
  mediaTypes?: string[] | string;
  options?: string[] | string;
  visibility?: string;
  isAnonymous?: boolean;
  allowTextResponse?: boolean;
};

export const primers = {
  create: (payload: CreatePrimerPayload) => {
    const normalized: CreatePrimerPayload = {
      ...payload,
      tags: toStringArray(payload.tags),
      mediaUrls: toStringArray(payload.mediaUrls),
      mediaTypes: toStringArray(payload.mediaTypes),
      options: toStringArray(payload.options),
      visibility: payload.visibility ?? "PUBLIC",
      isAnonymous: payload.isAnonymous ?? false,
    };

    return fetchAPI<ApiResponse<Primer>>("/primers", {
      method: "POST",
      body: JSON.stringify(normalized),
    });
  },

  getById: (id: string) =>
    fetchAPI<ApiResponse<Primer>>(`/primers/${encodeURIComponent(id)}`),

  // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ FIXED: this was incorrectly calling /notifications
  getFeed: (page = 1, limit = 20, category?: string) =>
    fetchAPI<PaginatedResponse<Primer>>(
      `/primers?page=${page}&limit=${limit}${
        category ? `&category=${encodeURIComponent(category)}` : ""
      }`
    ),

  getByUser: (userId: string, page = 1, limit = 20) =>
    fetchAPI<PaginatedResponse<Primer>>(
      `/primers/user/${encodeURIComponent(userId)}?page=${page}&limit=${limit}`
    ),

  update: (
    id: string,
    payload: Partial<CreatePrimerPayload> & { content?: string; visibility?: string }
  ) =>
    fetchAPI<ApiResponse<Primer>>(`/primers/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  archive: (id: string) =>
    fetchAPI<ApiResponse<Primer>>(`/primers/${encodeURIComponent(id)}/archive`, {
      method: "POST",
    }),

  delete: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/primers/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  yay: (id: string) =>
    fetchAPI<ApiResponse<{ yayed?: boolean; yayCount: number; converted: boolean; propositionId?: string }>>(
      `/primers/${encodeURIComponent(id)}/yay`,
      { method: "POST" }
    ),

  removeYay: (id: string) =>
    fetchAPI<ApiResponse<{ yayCount: number }>>(`/primers/${encodeURIComponent(id)}/yay`, {
      method: "DELETE",
    }),

  nay: (id: string) =>
    fetchAPI<ApiResponse<{ nayCount: number }>>(`/primers/${encodeURIComponent(id)}/nay`, {
      method: "POST",
    }),

  removeNay: (id: string) =>
    fetchAPI<ApiResponse<{ nayCount: number }>>(`/primers/${encodeURIComponent(id)}/nay`, {
      method: "DELETE",
    }),

  getComments: (id: string, page = 1, limit = 50) =>
    fetchAPI<PaginatedResponse<Comment>>(
      `/primers/${encodeURIComponent(id)}/comments?page=${page}&limit=${limit}`
    ),

  createComment: (id: string, content: string, parentId?: string) =>
    fetchAPI<ApiResponse<Comment>>(`/primers/${encodeURIComponent(id)}/comments`, {
      method: "POST",
      body: JSON.stringify({ content, parentId }),
    }),
};

/* =====================================================
   DRAFTS
===================================================== */
export type CreateDraftPayload = CreatePrimerPayload;

export const drafts = {
  create: (payload: CreateDraftPayload) => {
    const normalized: CreateDraftPayload = {
      ...payload,
      tags: toStringArray(payload.tags),
      mediaUrls: toStringArray(payload.mediaUrls),
      mediaTypes: toStringArray(payload.mediaTypes),
      options: toStringArray(payload.options),
      visibility: payload.visibility ?? "PUBLIC",
      isAnonymous: payload.isAnonymous ?? false,
    };

    return fetchAPI<ApiResponse<Draft>>("/drafts", {
      method: "POST",
      body: JSON.stringify(normalized),
    });
  },

  getById: (id: string) =>
    fetchAPI<ApiResponse<Draft>>(`/drafts/${encodeURIComponent(id)}`),

  getFeed: (page = 1, limit = 20, category?: string) =>
    fetchAPI<PaginatedResponse<Draft>>(
      `/drafts?page=${page}&limit=${limit}${
        category ? `&category=${encodeURIComponent(category)}` : ""
      }`
    ),

  getByUser: (userId: string, page = 1, limit = 20) =>
    fetchAPI<PaginatedResponse<Draft>>(
      `/drafts/user/${encodeURIComponent(userId)}?page=${page}&limit=${limit}`
    ),

  update: (
    id: string,
    payload: Partial<CreateDraftPayload> & { content?: string; visibility?: string }
  ) =>
    fetchAPI<ApiResponse<Draft>>(`/drafts/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  archive: (id: string) =>
    fetchAPI<ApiResponse<Draft>>(`/drafts/${encodeURIComponent(id)}/archive`, {
      method: "POST",
    }),

  delete: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/drafts/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  yay: (id: string) =>
    fetchAPI<ApiResponse<{ yayed?: boolean; yayCount: number; converted: boolean; propositionId?: string }>>(
      `/drafts/${encodeURIComponent(id)}/yay`,
      { method: "POST" }
    ),

  removeYay: (id: string) =>
    fetchAPI<ApiResponse<{ yayCount: number }>>(`/drafts/${encodeURIComponent(id)}/yay`, {
      method: "DELETE",
    }),

  nay: (id: string) =>
    fetchAPI<ApiResponse<{ nayCount: number }>>(`/drafts/${encodeURIComponent(id)}/nay`, {
      method: "POST",
    }),

  removeNay: (id: string) =>
    fetchAPI<ApiResponse<{ nayCount: number }>>(`/drafts/${encodeURIComponent(id)}/nay`, {
      method: "DELETE",
    }),

  getComments: (id: string, page = 1, limit = 50) =>
    fetchAPI<PaginatedResponse<Comment>>(
      `/drafts/${encodeURIComponent(id)}/comments?page=${page}&limit=${limit}`
    ),

  createComment: (id: string, content: string, parentId?: string) =>
    fetchAPI<ApiResponse<Comment>>(`/drafts/${encodeURIComponent(id)}/comments`, {
      method: "POST",
      body: JSON.stringify({ content, parentId }),
    }),

  convertToProposition: (id: string) =>
    fetchAPI<ApiResponse<{ propositionId?: string }>>(
      `/drafts/${encodeURIComponent(id)}/convert`,
      { method: "POST" }
    ),
};

/* =====================================================
   POSTS
===================================================== */
export type CreatePostPayload = {
  content: string;
  mediaUrls?: string[] | string;
  mediaTypes?: string[] | string;
  visibility?: string;
  isAnonymous?: boolean;
  postType?: "STANDARD" | "PUBLIC_SERVICE" | "SPONSORED";
};

export const posts = {
  create: (payload: CreatePostPayload) => {
    const normalized: CreatePostPayload = {
      ...payload,
      mediaUrls: toStringArray(payload.mediaUrls),
      mediaTypes: toStringArray(payload.mediaTypes),
      visibility: payload.visibility ?? "PUBLIC",
      isAnonymous: payload.isAnonymous ?? false,
    };

    return fetchAPI<ApiResponse<Post>>("/posts", {
      method: "POST",
      body: JSON.stringify(normalized),
    });
  },

  getById: (id: string) =>
    fetchAPI<ApiResponse<Post>>(`/posts/${encodeURIComponent(id)}`),

  update: (id: string, payload: Partial<CreatePostPayload> & { content?: string }) =>
    fetchAPI<ApiResponse<Post>>(`/posts/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  archive: (id: string) =>
    fetchAPI<ApiResponse<Post>>(`/posts/${encodeURIComponent(id)}/archive`, {
      method: "POST",
    }),

  getUserPosts: (userId: string, page = 1, limit = 20) =>
    fetchAPI<PaginatedResponse<Post>>(
      `/posts/user/${encodeURIComponent(userId)}?page=${page}&limit=${limit}`
    ),

      // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Add these (so PropositionsPage can call them)
  getActive: async (page = 1, limit = 20) => {
    const raw = await fetchAPI<any>(
      `/propositions/status/active?page=${page}&limit=${limit}`
    );
    return normalizePaginated<Proposition>(raw, page, limit);
  },

  getResults: async (page = 1, limit = 20) => {
    const raw = await fetchAPI<any>(
      `/propositions/status/results?page=${page}&limit=${limit}`
    );
    return normalizePaginated<Proposition>(raw, page, limit);
  },

  // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ (optional but recommended) normalize getFeed too
  getFeed: async (page = 1, limit = 20, category?: string, status?: string) => {
    const raw = await fetchAPI<any>(
      `/propositions?page=${page}&limit=${limit}${
        category ? `&category=${encodeURIComponent(category)}` : ""
      }${status ? `&status=${encodeURIComponent(status)}` : ""}`
    );
    return normalizePaginated<Proposition>(raw, page, limit);
  },


  delete: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/posts/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  yay: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/posts/${encodeURIComponent(id)}/yay`, {
      method: "POST",
    }),

  removeYay: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/posts/${encodeURIComponent(id)}/yay`, {
      method: "DELETE",
    }),

  nay: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/posts/${encodeURIComponent(id)}/nay`, {
      method: "POST",
    }),

  removeNay: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/posts/${encodeURIComponent(id)}/nay`, {
      method: "DELETE",
    }),

  bookmark: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/posts/${encodeURIComponent(id)}/bookmark`, {
      method: "POST",
    }),

  removeBookmark: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/posts/${encodeURIComponent(id)}/bookmark`, {
      method: "DELETE",
    }),

  getComments: (postId: string, page = 1, limit = 20) =>
    fetchAPI<PaginatedResponse<Comment>>(
      `/posts/${encodeURIComponent(postId)}/comments?page=${page}&limit=${limit}`
    ),

  createComment: (postId: string, content: string, parentId?: string) =>
    fetchAPI<ApiResponse<Comment>>(`/posts/${encodeURIComponent(postId)}/comments`, {
      method: "POST",
      body: JSON.stringify({ content, parentId }),
    }),
};

/* =====================================================
   AD POSTS
===================================================== */
export type CreateAdPostPayload = {
  title?: string | null;
  content: string;
  mediaUrls?: string[] | string;
  mediaTypes?: string[] | string;
  linkUrl?: string | null;
  visibility?: string;
  isAnonymous?: boolean;
};

export const adposts = {
  create: (payload: CreateAdPostPayload) => {
    const normalized: CreateAdPostPayload = {
      ...payload,
      mediaUrls: toStringArray(payload.mediaUrls),
      mediaTypes: toStringArray(payload.mediaTypes),
      visibility: payload.visibility ?? "PUBLIC",
      isAnonymous: payload.isAnonymous ?? false,
    };
    return fetchAPI<ApiResponse<AdPost>>("/adposts", {
      method: "POST",
      body: JSON.stringify(normalized),
    });
  },

  listMine: () => fetchAPI<ApiResponse<AdPost[]>>("/adposts/mine"),

  listApproved: (page = 1, limit = 20) =>
    fetchAPI<PaginatedResponse<AdPost>>(`/adposts/approved?page=${page}&limit=${limit}`),

  getById: (id: string) =>
    fetchAPI<ApiResponse<AdPost>>(`/adposts/${encodeURIComponent(id)}`),

  approve: (id: string) =>
    fetchAPI<ApiResponse<AdPost>>(`/adposts/${encodeURIComponent(id)}/approve`, {
      method: "POST",
    }),

  reject: (id: string) =>
    fetchAPI<ApiResponse<AdPost>>(`/adposts/${encodeURIComponent(id)}/reject`, {
      method: "POST",
    }),

  recordEvent: (id: string, type: "VIEW" | "CLICK") =>
    fetchAPI<ApiResponse<{ ok: boolean }>>(`/adposts/${encodeURIComponent(id)}/event`, {
      method: "POST",
      body: JSON.stringify({ type }),
    }),

  analytics: (days = 30) =>
    fetchAPI<ApiResponse<{ totals: { views: number; clicks: number }; ads: AdPost[]; daily: { date: string; views: number; clicks: number }[] }>>(
      `/adposts/analytics/summary?days=${days}`
    ),

  adminList: () => fetchAPI<ApiResponse<AdPost[]>>("/adposts/admin/all"),

  update: (id: string, payload: CreateAdPostPayload) => {
    const normalized: CreateAdPostPayload = {
      ...payload,
      mediaUrls: toStringArray(payload.mediaUrls),
      mediaTypes: toStringArray(payload.mediaTypes),
      visibility: payload.visibility ?? "PUBLIC",
      isAnonymous: payload.isAnonymous ?? false,
    };
    return fetchAPI<ApiResponse<AdPost>>(`/adposts/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(normalized),
    });
  },
};

/* =====================================================
   PROPOSITIONS
===================================================== */
export type CreatePropositionPayload = {
  title: string;
  content: string;
  category: string;
  options: string[];
  tags?: string[] | string;
  mediaUrls?: string[] | string;
  mediaTypes?: string[] | string;
  visibility?: string;
  isAnonymous?: boolean;
  allowTextResponse?: boolean;
};

export type VoteOption = {
  id: string;
  text: string;
  voteCount: number;
  percentage: number;
};

export type PropositionUserVote = {
  optionId: string;
  isAnonymous?: boolean;
};

function normalizeVoteResult(raw: any): ApiResponse<{ options: VoteOption[]; totalVotes: number }> {
  const data = raw?.data ?? raw;
  const rawOptions = Array.isArray(data) ? data : data?.options;
  const options: VoteOption[] = Array.isArray(rawOptions)
    ? rawOptions.map((option: any) => ({
        id: String(option?.id ?? ""),
        text: String(option?.text ?? ""),
        voteCount: Number(option?.voteCount ?? 0),
        percentage: Number(option?.percentage ?? 0),
      }))
    : [];
  const totalVotes =
    typeof data?.totalVotes === "number"
      ? data.totalVotes
      : options.reduce((sum, option) => sum + Number(option.voteCount || 0), 0);

  return {
    success: raw?.success ?? true,
    message: raw?.message,
    data: { options, totalVotes },
  };
}

export const propositions = {
  create: (payload: CreatePropositionPayload) => {
    const normalized: CreatePropositionPayload = {
      ...payload,
      options: Array.isArray(payload.options) ? payload.options : [],
      tags: toStringArray(payload.tags),
      mediaUrls: toStringArray(payload.mediaUrls),
      mediaTypes: toStringArray(payload.mediaTypes),
      visibility: payload.visibility ?? "PUBLIC",
      isAnonymous: payload.isAnonymous ?? false,
    };

    return fetchAPI<ApiResponse<Proposition>>("/propositions", {
      method: "POST",
      body: JSON.stringify(normalized),
    });
  },

  getComments: (id: string, page = 1, limit = 20) =>
  fetchAPI<PaginatedResponse<Comment>>(
      `/propositions/${encodeURIComponent(id)}/comments?page=${page}&limit=${limit}`
    ),

  createComment: (id: string, content: string, parentId?: string, isAnonymous = false) =>
    fetchAPI<ApiResponse<Comment>>(
      `/propositions/${encodeURIComponent(id)}/comments`,
      {
        method: "POST",
        body: JSON.stringify({ content, parentId, isAnonymous }),
      }
    ),

  getById: (id: string) =>
    fetchAPI<ApiResponse<Proposition>>(`/propositions/${encodeURIComponent(id)}`),

  vote: async (id: string, optionId?: string, textResponse?: string) => {
    const raw = await fetchAPI<any>(
      `/propositions/${encodeURIComponent(id)}/vote`,
      {
        method: "POST",
        body: JSON.stringify({ optionId, textResponse }),
      }
    );
    return normalizeVoteResult(raw);
  },

  yay: (id: string) =>
    fetchAPI<ApiResponse<{ yayed?: boolean; yayCount: number }>>(
      `/propositions/${encodeURIComponent(id)}/yay`,
      { method: "POST" }
    ),

  removeYay: (id: string) =>
    fetchAPI<ApiResponse<{ yayCount: number }>>(
      `/propositions/${encodeURIComponent(id)}/yay`,
      { method: "DELETE" }
    ),

  nay: (id: string) =>
    fetchAPI<ApiResponse<{ nayed?: boolean; nayCount: number }>>(
      `/propositions/${encodeURIComponent(id)}/nay`,
      { method: "POST" }
    ),

  removeNay: (id: string) =>
    fetchAPI<ApiResponse<{ nayCount: number }>>(
      `/propositions/${encodeURIComponent(id)}/nay`,
      { method: "DELETE" }
    ),

  getFeed: (page = 1, limit = 20, category?: string, status?: string) =>
    fetchAPI<PaginatedResponse<Proposition>>(
      `/propositions?page=${page}&limit=${limit}${
        category ? `&category=${encodeURIComponent(category)}` : ""
      }${status ? `&status=${encodeURIComponent(status)}` : ""}`
    ),

  getByUser: (userId: string, page = 1, limit = 20) =>
    fetchAPI<PaginatedResponse<Proposition>>(
      `/propositions/user/${encodeURIComponent(userId)}?page=${page}&limit=${limit}`
    ),

     getActive: (page = 1, limit = 20) =>
    fetchAPI<PaginatedResponse<Proposition>>(
      `/propositions/status/active?page=${page}&limit=${limit}`
    ),

  getResults: (page = 1, limit = 20) =>
    fetchAPI<PaginatedResponse<Proposition>>(
      `/propositions/status/results?page=${page}&limit=${limit}`
    ),
};

/* =====================================================
   FEED (minimal)
===================================================== */

type RawFeedItem =
  | { type: "POST" | "PRIMER" | "DRAFT" | "PROPOSITION" | "ADPOST"; data?: any; item?: any; createdAt?: string }
  | any;

export interface FeedItem {
  type: "post" | "primer" | "draft" | "proposition" | "adpost";
  id: string;
  author: User;
  createdAt: string;

  content?: string;
  title?: string;
  mediaUrls?: string[];
  mediaTypes?: string[];
  postType?: "STANDARD" | "PUBLIC_SERVICE" | "SPONSORED";
  linkUrl?: string | null;
  status?: string | null;
  approvedAt?: string | null;
  clickCount?: number;
  yayCount?: number;
  nayCount?: number;
  commentCount?: number;
  shareCount?: number;
  hasYayed?: boolean;
  hasNayed?: boolean;
  hasBookmarked?: boolean;

  options?: { id: string; text: string; voteCount: number; percentage: number }[];
  hasVoted?: boolean;
  userVoteOptionId?: string;
  votingEndsAt?: string;

  data?: any;
  item?: any;
  legacyType?: "POST" | "PRIMER" | "DRAFT" | "PROPOSITION" | "ADPOST";
}

export interface TrendingHashtag {
  id: string;
  tag: string;
  usageCount: number;
  count?: number;
}

function normalizeFeedType(t: any): "post" | "primer" | "draft" | "proposition" | "adpost" {
  if (!t) return "post";
  const s = String(t);
  if (s === "POST" || s === "post") return "post";
  if (s === "PRIMER" || s === "primer") return "primer";
  if (s === "DRAFT" || s === "draft") return "draft";
  if (s === "PROPOSITION" || s === "proposition") return "proposition";
  if (s === "ADPOST" || s === "adpost") return "adpost";
  return "post";
}

function normalizeFeedItem(raw: RawFeedItem): FeedItem {
  // already normalized (new backend)
  if (
    raw &&
    typeof raw === "object" &&
    raw.id &&
      (raw.type === "post" || raw.type === "primer" || raw.type === "draft" || raw.type === "proposition")
  ) {
    const data = raw.data ?? raw;
    const hasYayed = data?.hasYayed ?? raw.hasYayed ?? undefined;
    const hasNayed = data?.hasNayed ?? raw.hasNayed ?? undefined;
    const hasBookmarked = data?.hasBookmarked ?? raw.hasBookmarked ?? undefined;

    return {
      ...(raw as FeedItem),
      hasYayed,
      hasNayed,
      hasBookmarked,
      data: {
        ...(data ?? {}),
        id: String(data?.id ?? raw.id),
        hasYayed,
        hasNayed,
        hasBookmarked,
      },
    } as FeedItem;
  }

  const legacyType = raw?.type as "POST" | "PRIMER" | "DRAFT" | "PROPOSITION" | "ADPOST" | undefined;
  const type = normalizeFeedType(raw?.type);

  const payload = raw?.data ?? raw?.item ?? raw ?? {};

  const id = String(payload?.id ?? payload?._id ?? raw?.id ?? raw?._id ?? "");
  const createdAt = String(payload?.createdAt ?? raw?.createdAt ?? "");

  const author = (payload?.author ?? {}) as User;
  const hasYayed = payload?.hasYayed ?? raw?.hasYayed ?? undefined;
  const hasNayed = payload?.hasNayed ?? raw?.hasNayed ?? undefined;
  const hasBookmarked = payload?.hasBookmarked ?? raw?.hasBookmarked ?? undefined;

  const out: FeedItem = {
    type,
    id,
    author,
    createdAt,

    content: payload?.content ?? undefined,
    title: payload?.title ?? undefined,
    mediaUrls: Array.isArray(payload?.mediaUrls) ? payload.mediaUrls : undefined,
    mediaTypes: Array.isArray(payload?.mediaTypes) ? payload.mediaTypes : undefined,
    postType: payload?.postType ?? undefined,
    linkUrl: payload?.linkUrl ?? undefined,
    status: payload?.status ?? undefined,
    approvedAt: payload?.approvedAt ?? undefined,
    clickCount: payload?.clickCount ?? undefined,

    yayCount: payload?.yayCount ?? undefined,
    nayCount: payload?.nayCount ?? undefined,
    commentCount: payload?.commentCount ?? undefined,
    shareCount: payload?.shareCount ?? undefined,

    hasYayed,
    hasNayed,
    hasBookmarked,

    options: Array.isArray(payload?.options)
      ? payload.options.map((o: any) => ({
          id: String(o?.id ?? ""),
          text: String(o?.text ?? ""),
          voteCount: Number(o?.voteCount ?? 0),
          percentage: Number(o?.percentage ?? 0),
        }))
      : undefined,
    hasVoted: payload?.hasVoted ?? undefined,
    userVoteOptionId: payload?.userVoteOptionId ?? undefined,
    votingEndsAt: payload?.votingEndsAt ?? undefined,

    data: {
      ...(payload ?? {}),
      id,
      hasYayed,
      hasNayed,
      hasBookmarked,
      userVote:
        payload?.userVote?.optionId
          ? payload.userVote
          : payload?.userVoteOptionId
            ? { optionId: payload.userVoteOptionId, isAnonymous: payload?.isAnonymous ?? false }
            : payload?.userVote ?? null,
      hasVoted: payload?.hasVoted ?? undefined,
      userVoteOptionId: payload?.userVoteOptionId ?? undefined,
      options: Array.isArray(payload?.options)
        ? payload.options.map((o: any) => ({
            id: String(o?.id ?? ""),
            text: String(o?.text ?? ""),
            voteCount: Number(o?.voteCount ?? 0),
            percentage: Number(o?.percentage ?? 0),
          }))
        : payload?.options,
    },

    item: raw?.item,
    legacyType,
  };

  return out;
}

function normalizeFeedResponse(raw: any, page: number, limit: number): PaginatedResponse<FeedItem> {
  const base = normalizePaginated<RawFeedItem>(raw, page, limit);

  return {
    ...base,
    data: (base.data || []).map(normalizeFeedItem),
    pagination: {
      ...base.pagination,
      hasMore: base.pagination?.hasMore ?? base.pagination?.hasNext ?? false,
    },
  };
}

function normalizeTrendingHashtags(raw: any): ApiResponse<TrendingHashtag[]> {
  const success = !!raw?.success;
  const dataRaw = raw?.data ?? [];
  const data: TrendingHashtag[] = Array.isArray(dataRaw)
    ? dataRaw.map((h: any) => ({
        id: String(h?.id ?? h?._id ?? ""),
        tag: String(h?.tag ?? ""),
        usageCount: Number(h?.usageCount ?? h?.count ?? 0),
        count: h?.count != null ? Number(h.count) : undefined,
      }))
    : [];

  return { success, message: raw?.message, data };
}

/* =====================================================
   ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ INFINITE FEED TYPES (NEW)
===================================================== */
export interface InfiniteFeedResponse {
  data: FeedItem[];
  cursor?: string;
  hasMore: boolean;
}

export const feed = {
  getHome: async (page = 1, limit = 20) => {
    const raw = await fetchAPI<any>(`/feed/home?page=${page}&limit=${limit}`);
    return normalizeFeedResponse(raw, page, limit);
  },

  getAssociates: async (limit = 3) => {
    const raw = await fetchAPI<any>(`/feed/associates?limit=${limit}`);
    return normalizeFeedResponse(raw, 1, limit);
  },

  getExplore: async (page = 1, limit = 20) => {
    const raw = await fetchAPI<any>(`/feed/explore?page=${page}&limit=${limit}`);
    return normalizeFeedResponse(raw, page, limit);
  },

  getExploreInfinite: async (cursor?: string, limit = 10) => {
    const q = new URLSearchParams();
    q.set("limit", String(limit));
    if (cursor) q.set("cursor", cursor);

    const raw = await fetchAPI<ApiResponse<InfiniteFeedResponse>>(
      `/feed/explore/infinite?${q.toString()}`
    );

    const payload = raw?.data ?? { data: [], hasMore: true };
    return {
      ...raw,
      data: {
        ...payload,
        data: Array.isArray(payload.data) ? payload.data.map(normalizeFeedItem) : [],
        hasMore: !!payload.hasMore,
      },
    } as ApiResponse<InfiniteFeedResponse>;
  },

  getHashtag: async (tag: string, page = 1, limit = 20) => {
    const raw = await fetchAPI<any>(
      `/feed/hashtag/${encodeURIComponent(tag)}?page=${page}&limit=${limit}`
    );
    return normalizeFeedResponse(raw, page, limit);
  },

  getTrendingHashtags: async (limit = 12) => {
    const raw = await fetchAPI<any>(`/feed/trending/hashtags?limit=${limit}`);
    return normalizeTrendingHashtags(raw);
  },
};

/* =====================================================
   SEARCH
===================================================== */

  export type SearchType = "all" | "users" | "posts" | "primers" | "propositions" | "hashtags";

  export type SearchResults = {
    users: User[];
    posts: Post[];
    primers: Primer[];
    propositions: Proposition[];
    hashtags: TrendingHashtag[];
  };

  export const search = {
    query: async (q: string, type: SearchType = "all") => {
      const params = new URLSearchParams();
      params.set("q", q);
      if (type && type !== "all") params.set("type", type);

      // If your backend uses a different path, this is the ONLY line you change.
      const raw = await fetchAPI<any>(`/search?${params.toString()}`);

      // normalize to your ApiResponse shape
      // If your backend already returns { data: {...} } this will ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œjust workÃƒÂ¢Ã¢â€šÂ¬Ã‚Â.
      const payload = raw?.data ?? raw;

      return {
        success: raw?.success ?? true,
        message: raw?.message,
        data: {
          users: Array.isArray(payload?.users) ? payload.users : [],
          posts: Array.isArray(payload?.posts) ? payload.posts : [],
          primers: Array.isArray(payload?.primers) ? payload.primers : [],
          propositions: Array.isArray(payload?.propositions) ? payload.propositions : [],
          hashtags: Array.isArray(payload?.hashtags) ? payload.hashtags : [],
        },
      } as ApiResponse<SearchResults>;
    },
  };

/* =====================================================
   NOTIFICATIONS
===================================================== */
export type NotificationType =
  | "YAY"
  | "COMMENT"
  | "FOLLOW"
  | "VOTE"
  | "PRIMER_CONVERTED"
  | "PROPOSITION_ENDED"
  | "ASSOCIATE_REQUEST"
  | "ASSOCIATE_ACCEPTED"
  | "MENTION"
  | "LOGIN_APPROVAL";

function normalizePaginated<T>(
  raw: any,
  page: number,
  limit: number
): PaginatedResponse<T> {
  if (raw?.success && raw?.data?.data && raw?.data?.pagination) {
    return {
      success: !!raw.success,
      message: raw.message,
      data: Array.isArray(raw.data.data) ? raw.data.data : [],
      pagination: raw.data.pagination,
    };
  }

  if (raw?.data && raw?.pagination && Array.isArray(raw.data)) {
    return raw as PaginatedResponse<T>;
  }

  if (raw?.success && Array.isArray(raw?.data)) {
    const total = raw.data.length;
    return {
      success: true,
      message: raw.message,
      data: raw.data,
      pagination: {
        page,
        limit,
        total,
        totalPages: 1,
        hasNext: false,
      },
    };
  }

  if (Array.isArray(raw)) {
    const total = raw.length;
    return {
      success: true,
      data: raw,
      pagination: {
        page,
        limit,
        total,
        totalPages: 1,
        hasNext: false,
      },
    };
  }

  return {
    success: !!raw?.success,
    message: raw?.message,
    data: [],
    pagination: {
      page,
      limit,
      total: 0,
      totalPages: 0,
      hasNext: false,
    },
  };
}

export const notifications = {
  getFeed: (page = 1, limit = 20) =>
    fetchAPI<PaginatedResponse<Notification>>(
      `/notifications?page=${page}&limit=${limit}`
    ),

  getById: (id: string) =>
    fetchAPI<ApiResponse<Notification>>(
      `/notifications/${encodeURIComponent(id)}`
    ),

  markAsRead: (id: string) =>
    fetchAPI<ApiResponse<null>>(
      `/notifications/${encodeURIComponent(id)}/read`,
      { method: "POST" }
    ),

  markAllAsRead: () =>
    fetchAPI<ApiResponse<null>>(`/notifications/read-all`, { method: "POST" }),

  delete: (id: string) =>
    fetchAPI<ApiResponse<null>>(`/notifications/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  adminSend: (payload: {
    receiverId?: string;
    receiverIds?: string[];
    broadcast?: boolean;
    type?: string;
    title?: string;
    body: string;
    data?: Record<string, any>;
  }) =>
    fetchAPI<ApiResponse<{ sent: number }>>(`/notifications/admin/send`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
