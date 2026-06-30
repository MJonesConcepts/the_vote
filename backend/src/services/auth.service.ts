import prisma from "../config/database.js";
import config from "../config/index.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { AppError, sanitizeUser } from "../utils/helpers.js";
import { ensureSuperuserConnectionsForUser } from "../utils/superuser.js";
import { sendVerificationEmail } from "./email.service.js";
import { createOrResumeIdentityVerificationCase, recordIdentityInteractionLockOnChain } from "./identity-verification.service.js";
import { blockchain } from "./blockchain.service.js";
import { describeAuthOnboardingPolicy, getAuthOnboardingPolicy, isLegacyAuthorizedUser, requiresIdentityReview, requiresZkid } from "./auth-onboarding-policy.service.js";
import { notificationService } from "./notification.service.js";
import { sendLoginApprovalPush } from "./firebase.service.js";
import { socketService } from "./socket.service.js";

type RegisterInput = {
  email: string;
  username: string;
  displayName: string;
  location: string;
  timeZone: string;
  password: string;
};

type LoginInput = {
  // your frontend might send one of these shapes
  emailOrUsername?: string;
  email?: string;
  username?: string;
  password: string;
};

type ZkidSetupTokenPayload = {
  userId: string;
  purpose: "zkid_setup";
};

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function normalizeUsername(username: string) {
  return username.trim().toLowerCase();
}

function signAccessToken(userId: string, tokenId: string) {
  return jwt.sign({ userId, tokenId }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
}

function signRefreshToken(userId: string, tokenId: string) {
  return jwt.sign({ userId, tokenId }, config.jwt.refreshSecret, {
    expiresIn: config.jwt.refreshExpiresIn,
  });
}

function signZkidSetupToken(userId: string) {
  return jwt.sign({ userId, purpose: "zkid_setup" } satisfies ZkidSetupTokenPayload, config.jwt.secret, {
    expiresIn: "30m",
  });
}

function verifyRefreshToken(token: string): { userId: string; tokenId: string } {
  try {
    const decoded = jwt.verify(token, config.jwt.refreshSecret) as any;
    const userId = decoded?.userId as string | undefined;
    const tokenId = decoded?.tokenId as string | undefined;
    if (!userId || !tokenId) throw new Error("Invalid refresh payload");
    return { userId, tokenId };
  } catch {
    throw new AppError("Invalid refresh token", 401);
  }
}

function buildVerificationLink(token: string) {
  const base = config.frontendUrl.replace(/\/$/, "");
  return `${base}/auth/verify?token=${encodeURIComponent(token)}`;
}

function isAndroidAppUserAgent(userAgent?: string) {
  const ua = (userAgent || "").toLowerCase();
  return ua.includes("android") && ua.includes("; wv)");
}

function isIdentityReviewApproved(user: { role?: string | null; identityVerificationStatus?: string | null; identityVerifiedAt?: Date | null }) {
  return user.role === "SUPERUSER" || Boolean(user.identityVerificationStatus === "APPROVED" && user.identityVerifiedAt);
}

export class AuthService {
  async getLoginPolicy(identifier: string) {
    const key = identifier.trim().toLowerCase();
    if (!key) throw new AppError("Email or username is required", 400);

    const user = await prisma.user.findFirst({
      where: { OR: [{ email: key }, { username: key }] },
      select: { id: true, role: true, emailVerified: true, createdAt: true, identityVerificationStatus: true, identityVerifiedAt: true },
    });

    const policy = await getAuthOnboardingPolicy();
    const legacyAuthorized = Boolean(user && isLegacyAuthorizedUser(user, policy));
    const reviewApproved = Boolean(user && (legacyAuthorized || isIdentityReviewApproved(user)));
    const zkidPolicyActive = requiresZkid(policy) && reviewApproved && !legacyAuthorized;
    const identity = zkidPolicyActive && user && user.role !== "SUPERUSER"
      ? await prisma.zkidIdentity.findFirst({
          where: { userId: user.id, status: "ACTIVE", revokedAt: null },
          select: { id: true },
        })
      : null;

    return {
      zkidRequired: Boolean(zkidPolicyActive && (user?.role === "SUPERUSER" || identity)),
      zkidSetupRequired: Boolean(zkidPolicyActive && user?.role !== "SUPERUSER" && !identity),
      onboardingPolicy: describeAuthOnboardingPolicy(policy),
    };
  }
  /**
   * POST /auth/register
   */
  async register(input: RegisterInput) {
    const email = normalizeEmail(input.email);
    const username = normalizeUsername(input.username);

    const exists = await prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
      select: { email: true, username: true },
    });
    if (exists) {
      const emailMatches = exists.email === email;
      const usernameMatches = exists.username === username;
      if (emailMatches && usernameMatches) throw new AppError("Email and username are already in use", 409);
      if (emailMatches) throw new AppError("Email is already in use", 409);
      if (usernameMatches) throw new AppError("Username is already in use", 409);
      throw new AppError("Email or username already in use", 409);
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    const user = await prisma.user.create({
      data: {
        email,
        username,
        displayName: input.displayName.trim(),
        location: input.location.trim(),
        timeZone: input.timeZone.trim(),
        password: passwordHash,
      },
    });

    const verificationToken = crypto.randomUUID();
    const verifyExpiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24); // 24 hours
    await prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        token: verificationToken,
        expiresAt: verifyExpiresAt,
      },
    });

    const verifyUrl = buildVerificationLink(verificationToken);
    let emailId: string | undefined;
    try {
      emailId = await sendVerificationEmail(user.email, verifyUrl, user.displayName ?? undefined);
    } catch (error) {
      console.error("Failed to send verification email:", error);
      console.log("\n[dev] Verification link:", verifyUrl, "\n");
    }

    try {
      await ensureSuperuserConnectionsForUser(user.id);
    } catch (error) {
      console.error("Failed to link superuser follows:", error);
    }

    const onboardingPolicy = await getAuthOnboardingPolicy();
    if (requiresIdentityReview(onboardingPolicy) && user.role !== "SUPERUSER") {
      recordIdentityInteractionLockOnChain(user.id, "NOT_STARTED", "signup_requires_email_and_identity", {
        actorId: user.id,
      });
    }

    return {
      pending: true,
      ...(emailId ? { emailId } : {}),
      ...(config.email.debugVerificationLinks ? { verificationUrl: verifyUrl } : {}),
    };
  }

  /**
   * POST /auth/login
   */
  async login(input: LoginInput, meta: { ip?: string; userAgent?: string } = {}) {
    const key = (input.emailOrUsername ?? input.email ?? input.username ?? "")
      .trim()
      .toLowerCase();

    if (!key) throw new AppError("Email or username is required", 400);
    if (!input.password) throw new AppError("Password is required", 400);

    const user = await prisma.user.findFirst({
      where: { OR: [{ email: key }, { username: key }] },
    });

    if (!user) throw new AppError("Invalid credentials", 401);

    const ok = await bcrypt.compare(input.password, user.password);
    if (!ok) throw new AppError("Invalid credentials", 401);

    if (user.suspendedAt) {
      throw new AppError("This account is suspended. Please contact admin to resolve the issue.", 403, "ACCOUNT_SUSPENDED", {
        suspendedAt: user.suspendedAt,
        reason: user.suspensionReason,
      });
    }

    if (!user.emailVerified) {
      throw new AppError("Please verify your email before logging in. Check your inbox for the verification link.", 403, "EMAIL_NOT_VERIFIED");
    }

    const onboardingPolicy = await getAuthOnboardingPolicy();
    const legacyAuthorized = isLegacyAuthorizedUser(user, onboardingPolicy);
    const identityApproved = legacyAuthorized || isIdentityReviewApproved(user);
    let loginIdentityId: string | null = null;
    let loginMethod = user.role === "SUPERUSER"
      ? "password_superuser"
      : legacyAuthorized
        ? "password_legacy_email"
        : identityApproved
          ? "password"
          : "password_identity_pending";

    if (identityApproved && !legacyAuthorized && requiresZkid(onboardingPolicy) && user.role !== "SUPERUSER") {
      const identity = await prisma.zkidIdentity.findFirst({
        where: { userId: user.id, status: "ACTIVE", revokedAt: null },
        select: { id: true },
      });
      if (!identity) {
        throw new AppError("ZKID sign-in requires biometric setup for this account.", 403, "ZKID_SETUP_REQUIRED", { zkidSetupToken: signZkidSetupToken(user.id), email: user.email });
      }
      loginIdentityId = identity.id;
      loginMethod = "password_plus_zkid";

      const activeSessionCount = await prisma.refreshToken.count({
        where: { userId: user.id, expiresAt: { gt: new Date() } },
      });
      if (activeSessionCount > 0) {
        if (isAndroidAppUserAgent(meta.userAgent)) {
          socketService.emitSessionRevoked(user.id, {
            reason: "auth_device_handoff",
            message: "Your session was ended because your authentication device signed back in.",
          });
          await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
          await blockchain.userLoggedOff({ userId: user.id, identityId: identity.id, method: "android_auth_device_handoff" });
          console.log("[auth] Android auth device cleared other active sessions", {
            userId: user.id,
            activeSessionCount,
          });
        } else {
          const challenge = await this.createLoginApprovalChallengeForUser(user.id, {
            ip: meta.ip,
            userAgent: meta.userAgent,
            reason: "separate_device_login",
          });
        const hasLiveApprovalChannel =
          challenge.delivery === "push_notification" || socketService.isUserOnline(user.id);

        if (hasLiveApprovalChannel) {
          throw new AppError("Approve this sign-in from your active device.", 403, "LOGIN_APPROVAL_REQUIRED", {
            challengeId: challenge.id,
            expiresAt: challenge.expiresAt,
            delivery: challenge.delivery,
          });
        }

        socketService.emitSessionRevoked(user.id, {
          reason: "stale_session_replaced",
          message: "Your previous session was ended before this sign-in continued.",
        });

        await Promise.all([
          prisma.loginApprovalChallenge.update({
            where: { id: challenge.id },
            data: { status: "EXPIRED" },
          }).catch(() => null),
          prisma.refreshToken.deleteMany({ where: { userId: user.id } }),
        ]);
        await blockchain.userLoggedOff({ userId: user.id, identityId: loginIdentityId, method: "stale_session_replaced" });
          console.log("[auth] Cleared stale sessions with no approval channel", {
            userId: user.id,
            activeSessionCount,
            challengeId: challenge.id,
            delivery: challenge.delivery,
          });
        }
      }
    }

    const refreshRecord = await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: crypto.randomUUID(),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      },
    });

    const accessToken = signAccessToken(user.id, refreshRecord.id);
    const refreshToken = signRefreshToken(user.id, refreshRecord.id);
    await blockchain.userLoggedOn({
      userId: user.id,
      identityId: loginIdentityId,
      method: loginMethod,
      sessionId: refreshRecord.id,
    });

    return {
      user: sanitizeUser(user),
      accessToken,
      refreshToken,
    };
  }


  async issueZkidSetupTokenForUser(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) throw new AppError("User not found", 404);
    if (!user.emailVerified) {
      throw new AppError("Please verify your email before setting up biometrics.", 403, "EMAIL_NOT_VERIFIED");
    }
    const onboardingPolicy = await getAuthOnboardingPolicy();
    if (user.role === "SUPERUSER" || !requiresZkid(onboardingPolicy) || isLegacyAuthorizedUser(user, onboardingPolicy)) {
      return { needsZkidSetup: false, email: user.email };
    }
    if (!isIdentityReviewApproved(user)) {
      throw new AppError("Identity verification must be approved before biometric setup.", 403, "IDENTITY_REVIEW_REQUIRED", {
        identityVerificationStatus: user.identityVerificationStatus,
      });
    }

    const identity = await prisma.zkidIdentity.findFirst({
      where: { userId: user.id, status: "ACTIVE", revokedAt: null },
      select: { id: true },
    });

    return {
      needsZkidSetup: !identity,
      email: user.email,
      ...(!identity ? { zkidSetupToken: signZkidSetupToken(user.id) } : {}),
    };
  }
  async issueZkidSetupToken(input: LoginInput) {
    const key = (input.emailOrUsername ?? input.email ?? input.username ?? "")
      .trim()
      .toLowerCase();

    if (!key) throw new AppError("Email or username is required", 400);
    if (!input.password) throw new AppError("Password is required", 400);

    const user = await prisma.user.findFirst({
      where: { OR: [{ email: key }, { username: key }] },
    });

    if (!user) throw new AppError("Invalid credentials", 401);

    const ok = await bcrypt.compare(input.password, user.password);
    if (!ok) throw new AppError("Invalid credentials", 401);

    if (user.suspendedAt) {
      throw new AppError("This account is suspended. Please contact admin to resolve the issue.", 403, "ACCOUNT_SUSPENDED", {
        suspendedAt: user.suspendedAt,
        reason: user.suspensionReason,
      });
    }

    if (!user.emailVerified) {
      throw new AppError("Please verify your email before logging in. Check your inbox for the verification link.", 403, "EMAIL_NOT_VERIFIED");
    }

    const onboardingPolicy = await getAuthOnboardingPolicy();
    if (user.role === "SUPERUSER" || !requiresZkid(onboardingPolicy) || isLegacyAuthorizedUser(user, onboardingPolicy)) {
      return { needsZkidSetup: false, email: user.email };
    }

    if (!isIdentityReviewApproved(user)) {
      throw new AppError("Identity verification must be approved before biometric setup.", 403, "IDENTITY_REVIEW_REQUIRED", {
        identityVerificationStatus: user.identityVerificationStatus,
      });
    }

    const identity = await prisma.zkidIdentity.findFirst({
      where: { userId: user.id, status: "ACTIVE", revokedAt: null },
      select: { id: true },
    });

    return {
      needsZkidSetup: !identity,
      email: user.email,
      ...(!identity ? { zkidSetupToken: signZkidSetupToken(user.id) } : {}),
    };
  }
  async registerMobileDevice(userId: string, input: {
    platform: string;
    deviceId: string;
    deviceName?: string;
    appInstanceId?: string;
    pushToken?: string;
    pushProvider?: string;
    attestationHash?: string;
  }) {
    const identity = await prisma.zkidIdentity.findFirst({
      where: { userId, status: "ACTIVE", revokedAt: null },
      select: { id: true },
    });

    const device = await prisma.userDevice.upsert({
      where: { userId_deviceId: { userId, deviceId: input.deviceId } },
      create: {
        userId,
        zkidIdentityId: identity?.id,
        platform: input.platform,
        deviceId: input.deviceId,
        deviceName: input.deviceName,
        appInstanceId: input.appInstanceId,
        pushToken: input.pushToken,
        pushProvider: input.pushProvider || "FCM",
        attestationHash: input.attestationHash,
        lastSeenAt: new Date(),
      },
      update: {
        zkidIdentityId: identity?.id,
        platform: input.platform,
        deviceName: input.deviceName,
        appInstanceId: input.appInstanceId,
        pushToken: input.pushToken,
        pushProvider: input.pushProvider || "FCM",
        attestationHash: input.attestationHash,
        lastSeenAt: new Date(),
        revokedAt: null,
      },
      select: {
        id: true,
        platform: true,
        deviceId: true,
        deviceName: true,
        pushProvider: true,
        lastSeenAt: true,
        revokedAt: true,
      },
    });

    return device;
  }

  async createLoginApprovalChallenge(input: LoginInput, meta: { ip?: string; userAgent?: string } = {}) {
    const key = (input.emailOrUsername ?? input.email ?? input.username ?? "")
      .trim()
      .toLowerCase();

    if (!key) throw new AppError("Email or username is required", 400);
    if (!input.password) throw new AppError("Password is required", 400);

    const user = await prisma.user.findFirst({
      where: { OR: [{ email: key }, { username: key }] },
    });
    if (!user) throw new AppError("Invalid credentials", 401);

    const ok = await bcrypt.compare(input.password, user.password);
    if (!ok) throw new AppError("Invalid credentials", 401);

    if (user.suspendedAt) {
      throw new AppError("This account is suspended. Please contact admin to resolve the issue.", 403, "ACCOUNT_SUSPENDED", {
        suspendedAt: user.suspendedAt,
        reason: user.suspensionReason,
      });
    }

    if (!user.emailVerified) {
      throw new AppError("Please verify your email before logging in. Check your inbox for the verification link.", 403, "EMAIL_NOT_VERIFIED");
    }
    if (user.role === "SUPERUSER") {
      throw new AppError("Superuser does not use mobile login approval.", 400, "LOGIN_APPROVAL_NOT_REQUIRED");
    }

    const identity = await prisma.zkidIdentity.findFirst({
      where: { userId: user.id, status: "ACTIVE", revokedAt: null },
      select: { id: true },
    });
    if (!identity) {
      throw new AppError("ZKID sign-in requires biometric setup for this account.", 403, "ZKID_SETUP_REQUIRED", { zkidSetupToken: signZkidSetupToken(user.id), email: user.email });
    }

    return this.createLoginApprovalChallengeForUser(user.id, {
      ip: meta.ip,
      userAgent: meta.userAgent,
      reason: "manual_login_approval_request",
    });
  }

  private async createLoginApprovalChallengeForUser(userId: string, meta: { ip?: string; userAgent?: string; reason?: string } = {}) {
    const [devices, userPush] = await Promise.all([
      prisma.userDevice.findMany({
        where: { userId, revokedAt: null, pushToken: { not: null } },
        orderBy: { lastSeenAt: "desc" },
        select: { id: true, pushToken: true },
      }),
      prisma.user.findUnique({ where: { id: userId }, select: { fcmToken: true } }),
    ]);
    const expiresAt = new Date(Date.now() + 1000 * 60 * 5);
    const challenge = await prisma.loginApprovalChallenge.create({
      data: {
        userId,
        deviceId: devices[0]?.id,
        challengeTokenHash: crypto.createHash("sha256").update(crypto.randomBytes(32)).digest("hex"),
        requestedFromIp: meta.ip,
        requestedUserAgent: meta.userAgent,
        expiresAt,
      },
      select: { id: true, status: true, expiresAt: true, createdAt: true },
    });

    const title = "Approve new sign-in";
    const body = "A new device is trying to sign in. Permit it only if this was you.";

    await notificationService.createAndSend(
      userId,
      "LOGIN_APPROVAL",
      title,
      body,
      undefined,
      {
        challengeId: challenge.id,
        expiresAt,
        reason: meta.reason || "separate_device_login",
      }
    );

    const tokens = Array.from(new Set([
      ...devices.map((device) => device.pushToken).filter((token): token is string => Boolean(token)),
      ...(userPush?.fcmToken ? [userPush.fcmToken] : []),
    ]));
    const pushResults = await Promise.all(tokens.map((token) => sendLoginApprovalPush(token, {
      challengeId: challenge.id,
      expiresAt: expiresAt.toISOString(),
      title,
      body,
    })));
    const pushed = pushResults.some((result) => result === 'sent');
    const pushSummary = pushResults.reduce<Record<string, number>>((summary, result) => {
      summary[result] = (summary[result] ?? 0) + 1;
      return summary;
    }, {});
    console.log('[auth] Login approval challenge created', {
      challengeId: challenge.id,
      userId,
      deviceCount: devices.length,
      tokenCount: tokens.length,
      delivery: pushed ? 'push_notification' : 'internal_notification',
      pushSummary,
    });

    return {
      ...challenge,
      enrolledDeviceCount: devices.length,
      delivery: pushed ? "push_notification" : "internal_notification",
    };
  }

  async getLoginApprovalChallengeStatus(challengeId: string) {
    const challenge = await prisma.loginApprovalChallenge.findUnique({
      where: { id: challengeId },
      select: { id: true, status: true, expiresAt: true, approvedAt: true, rejectedAt: true, consumedAt: true },
    });
    if (!challenge) throw new AppError("Login approval challenge not found", 404);
    if (challenge.status === "PENDING" && challenge.expiresAt.getTime() <= Date.now()) {
      return prisma.loginApprovalChallenge.update({
        where: { id: challenge.id },
        data: { status: "EXPIRED" },
        select: { id: true, status: true, expiresAt: true, approvedAt: true, rejectedAt: true, consumedAt: true },
      });
    }
    return challenge;
  }

  async resolveLoginApprovalChallenge(userId: string, challengeId: string, action: "APPROVED" | "REJECTED", devicePublicId?: string) {
    const challenge = await prisma.loginApprovalChallenge.findFirst({
      where: { id: challengeId, userId },
      include: { device: true },
    });
    if (!challenge) throw new AppError("Login approval challenge not found", 404);
    if (challenge.status !== "PENDING") throw new AppError("Login approval challenge is no longer pending", 409);
    if (challenge.expiresAt.getTime() <= Date.now()) {
      await prisma.loginApprovalChallenge.update({ where: { id: challenge.id }, data: { status: "EXPIRED" } });
      throw new AppError("Login approval challenge expired", 410, "LOGIN_APPROVAL_EXPIRED");
    }
    if (devicePublicId && challenge.device?.deviceId !== devicePublicId) {
      throw new AppError("This device cannot approve the login challenge", 403, "LOGIN_APPROVAL_DEVICE_MISMATCH");
    }

    const resolved = await prisma.loginApprovalChallenge.update({
      where: { id: challenge.id },
      data: {
        status: action,
        approvedAt: action === "APPROVED" ? new Date() : null,
        rejectedAt: action === "REJECTED" ? new Date() : null,
      },
      select: { id: true, status: true, expiresAt: true, approvedAt: true, rejectedAt: true },
    });

    if (action === "APPROVED") {
      socketService.emitSessionRevoked(userId, {
        reason: "approved_new_device_login",
        message: "Your session was ended because a new sign-in was approved.",
      });
      await prisma.refreshToken.deleteMany({ where: { userId } });
      await blockchain.userLoggedOff({ userId, method: "approved_new_device_login" });
    }

    return resolved;
  }

  async consumeLoginApprovalChallenge(challengeId: string) {
    const challenge = await prisma.loginApprovalChallenge.findUnique({
      where: { id: challengeId },
      include: { user: true },
    });
    if (!challenge) throw new AppError("Login approval challenge not found", 404);
    if (challenge.status !== "APPROVED") throw new AppError("Login approval challenge is not approved", 409);
    if (challenge.consumedAt) throw new AppError("Login approval challenge has already been used", 409);
    if (challenge.expiresAt.getTime() <= Date.now()) {
      await prisma.loginApprovalChallenge.update({ where: { id: challenge.id }, data: { status: "EXPIRED" } });
      throw new AppError("Login approval challenge expired", 410, "LOGIN_APPROVAL_EXPIRED");
    }

    await prisma.loginApprovalChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date(), status: "CONSUMED" },
    });

    const refreshRecord = await prisma.refreshToken.create({
      data: {
        userId: challenge.user.id,
        token: crypto.randomUUID(),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      },
    });
    const accessToken = signAccessToken(challenge.user.id, refreshRecord.id);
    const refreshToken = signRefreshToken(challenge.user.id, refreshRecord.id);
    await blockchain.userLoggedOn({
      userId: challenge.user.id,
      identityId: "mobile-login-approval",
      method: "mobile_push_approval",
      sessionId: refreshRecord.id,
    });

    return { user: sanitizeUser(challenge.user), accessToken, refreshToken };
  }
  /**
   * POST /auth/refresh
   */
  async refreshToken(refreshToken: string) {
    if (!refreshToken) throw new AppError("Refresh token is required", 400);

    const { userId, tokenId } = verifyRefreshToken(refreshToken);

    const record = await prisma.refreshToken.findUnique({ where: { id: tokenId } });
    if (!record) throw new AppError("Invalid refresh token", 401);
    if (record.userId !== userId) throw new AppError("Invalid refresh token", 401);
    if (record.expiresAt.getTime() < Date.now()) throw new AppError("Refresh token expired", 401);

    const accessToken = signAccessToken(userId, tokenId);

    // optional: rotate refresh token (more secure) â€” keeping simple unless you want rotation
    return { accessToken };
  }

  /**
   * POST /auth/logout
   * - if refreshToken provided => logout that session
   * - else => logout all sessions
   */
  async logout(userId: string, refreshToken?: string) {
    if (!userId) throw new AppError("Unauthorized", 401);

    if (refreshToken) {
      const { tokenId } = verifyRefreshToken(refreshToken);
      await prisma.refreshToken.deleteMany({ where: { id: tokenId, userId } });
      await blockchain.userLoggedOff({ userId, method: "refresh_token_logout", sessionId: tokenId });
      return { ok: true };
    }

    await prisma.refreshToken.deleteMany({ where: { userId } });
    await blockchain.userLoggedOff({ userId, method: "all_sessions_logout" });
    return { ok: true };
  }

  /**
   * POST /auth/change-password
   */
  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    if (!userId) throw new AppError("Unauthorized", 401);
    if (!currentPassword || !newPassword) throw new AppError("Missing password fields", 400);

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError("User not found", 404);

    const ok = await bcrypt.compare(currentPassword, user.password);
    if (!ok) throw new AppError("Current password is incorrect", 400);

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await prisma.user.update({
      where: { id: userId },
      data: { password: passwordHash },
    });

    // revoke all sessions after password change
    await prisma.refreshToken.deleteMany({ where: { userId } });
    await blockchain.userLoggedOff({ userId, method: "password_change_session_revoke" });

    return { ok: true };
  }

  /**
   * POST /auth/forgot-password
   * NOTE: requires fields on User:
   *   passwordResetToken   String?
   *   passwordResetExpires DateTime?
   * If you don't want to add them yet, I can rewrite this to no-op.
   */
  async forgotPassword(email: string) {
    const normalized = normalizeEmail(email);

    const user = await prisma.user.findUnique({
      where: { email: normalized },
      select: { id: true },
    });

    // Don't reveal whether email exists
    if (!user) return { ok: true };

    const resetToken = crypto.randomUUID();
    const expires = new Date(Date.now() + 1000 * 60 * 15); // 15 minutes

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: resetToken as any,
        passwordResetExpires: expires as any,
      },
    });

    // For now, return token only in development to help you test
    if (config.nodeEnv !== "production") {
      return { ok: true, resetToken };
    }

    return { ok: true };
  }

  /**
   * POST /auth/verify-email
   */
  async verifyEmail(token: string) {
    if (!token) throw new AppError("Verification token is required", 400);

    const record = await prisma.emailVerificationToken.findUnique({
      where: { token },
      include: { user: true },
    });
    if (!record) throw new AppError("Invalid or expired verification link", 400);
    if (record.expiresAt.getTime() < Date.now()) {
      await prisma.emailVerificationToken.delete({ where: { token } }).catch(() => undefined);
      throw new AppError("Verification link expired", 400);
    }

    const user = record.user;
    const verifiedAt = new Date();
    const onboardingPolicy = await getAuthOnboardingPolicy();
    const identityRequired = requiresIdentityReview(onboardingPolicy) && user.role !== "SUPERUSER";
    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        identityReviewRequiredAt: identityRequired ? verifiedAt : null,
      },
    });
    if (identityRequired) {
      recordIdentityInteractionLockOnChain(user.id, "NOT_STARTED", "email_verified_identity_required", {
        actorId: user.id,
        effectiveAt: verifiedAt.toISOString(),
      });
    }
    await prisma.emailVerificationToken.delete({ where: { token } });

    const needsIdentityVerification =
      identityRequired && user.identityVerificationStatus !== "APPROVED";

    if (needsIdentityVerification) {
      await createOrResumeIdentityVerificationCase(user.id).catch((error) => {
        console.error("Failed to prepare identity verification case after email verification:", error);
      });
    }

    const needsZkidSetup =
      !needsIdentityVerification &&
      requiresZkid(onboardingPolicy) &&
      user.role !== "SUPERUSER" &&
      !(await prisma.zkidIdentity.findFirst({
        where: { userId: user.id, status: "ACTIVE", revokedAt: null },
        select: { id: true },
      }));

    return {
      verified: true,
      email: user.email,
      needsIdentityVerification,
      needsZkidSetup,
      ...(needsZkidSetup ? { zkidSetupToken: signZkidSetupToken(user.id) } : {}),
    };
  }

  /**
   * POST /auth/resend-verification
   */
  async resendVerification(identifier: string) {
    const normalized = identifier.trim().toLowerCase();
    const user = await prisma.user.findFirst({
      where: { OR: [{ email: normalized }, { username: normalized }] },
    });

    // Do not reveal whether an email/username exists.
    if (!user) return { sent: true };
    if (user.emailVerified) throw new AppError("This account is already verified", 400);

    // Delete any existing tokens for this user
    await prisma.emailVerificationToken.deleteMany({ where: { userId: user.id } });

    const verificationToken = crypto.randomUUID();
    const verifyExpiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24);
    await prisma.emailVerificationToken.create({
      data: { userId: user.id, token: verificationToken, expiresAt: verifyExpiresAt },
    });

    const verifyUrl = buildVerificationLink(verificationToken);
    let emailId: string | undefined;
    try {
      emailId = await sendVerificationEmail(user.email, verifyUrl, user.displayName ?? undefined);
    } catch (error) {
      console.error("Failed to resend verification email:", error);
      console.log("\n[dev] Verification link:", verifyUrl, "\n");
      throw new AppError("Unable to send verification email right now. Try again in a few minutes.", 502);
    }

    return {
      sent: true,
      ...(emailId ? { emailId } : {}),
      ...(config.email.debugVerificationLinks ? { verificationUrl: verifyUrl } : {}),
    };
  }

  /**
   * DELETE /auth/account
   * Anonymises the user row and deletes personal/auth records.
   * Content (posts, votes, comments, etc.) is intentionally preserved.
   */
  async deleteAccount(userId: string) {
    const deletedAt = new Date().toISOString();
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, username: true },
    });

    await prisma.$transaction(async (tx) => {
      // Delete views of the user's own stories first, then the stories themselves
      const userStoryIds = await tx.story
        .findMany({ where: { authorId: userId }, select: { id: true } })
        .then((s) => s.map((r) => r.id));
      if (userStoryIds.length) {
        await tx.storyView.deleteMany({ where: { storyId: { in: userStoryIds } } });
      }
      await tx.story.deleteMany({ where: { authorId: userId } });

      // Personal/session records
      await tx.storyView.deleteMany({ where: { userId } });
      await tx.share.deleteMany({ where: { userId } });
      await tx.bookmark.deleteMany({ where: { userId } });
      await tx.mention.deleteMany({ where: { userId } });
      await tx.report.deleteMany({ where: { reporterId: userId } });
      await tx.externalContact.deleteMany({ where: { ownerId: userId } });

      // Social graph
      await tx.follow.deleteMany({ where: { OR: [{ followerId: userId }, { followingId: userId }] } });
      await tx.associate.deleteMany({ where: { OR: [{ initiatorId: userId }, { receiverId: userId }] } });
      await tx.block.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } });
      await tx.groupMember.deleteMany({ where: { userId } });

      // Notifications & auth tokens
      await tx.notification.deleteMany({ where: { OR: [{ receiverId: userId }, { senderId: userId }] } });
      await tx.session.deleteMany({ where: { userId } });
      await tx.refreshToken.deleteMany({ where: { userId } });
      await tx.emailVerificationToken.deleteMany({ where: { userId } });

      // Anonymise the user row â€” keeps FK references intact for posts/votes/comments
      await tx.user.update({
        where: { id: userId },
        data: {
          email: `deleted_${userId}@deleted.iswi`,
          username: `deleted_${userId.slice(-8)}`,
          password: "",
          displayName: null,
          bio: null,
          avatar: null,
          coverImage: null,
          location: null,
          website: null,
          timeZone: null,
          emailVerified: false,
          isVerified: false,
          googleId: null,
          githubId: null,
          matrixAccessToken: null,
          matrixUserId: null,
          matrixDeviceId: null,
          passwordResetToken: null,
          passwordResetExpires: null,
          twoFactorSecret: null,
          twoFactorEnabled: false,
        },
      });
    });

    if (user) {
      await blockchain.userLoggedOff({ userId: user.id, method: "account_deleted" });
      blockchain.accountResetDeleted({
        userId: user.id,
        emailHash: crypto.createHash("sha256").update(user.email.trim().toLowerCase()).digest("hex"),
        usernameHash: crypto.createHash("sha256").update(user.username.trim().toLowerCase()).digest("hex"),
        mode: "USER_SELF_DELETE",
        actorId: user.id,
        reason: "user_requested_account_deletion",
        deletedAt,
      });
    }
  }
}

export const authService = new AuthService();
