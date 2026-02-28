import prisma from "../config/database.js";
import config from "../config/index.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { AppError, sanitizeUser } from "../utils/helpers.js";
import { ensureSuperuserConnectionsForUser } from "../utils/superuser.js";
import { sendVerificationEmail } from "./email.service.js";
import { getMatrixAccessForUser } from "./matrixAuth.service.js";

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

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function normalizeUsername(username: string) {
  return username.trim().toLowerCase();
}

function signAccessToken(userId: string) {
  return jwt.sign({ userId }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
}

function signRefreshToken(userId: string, tokenId: string) {
  return jwt.sign({ userId, tokenId }, config.jwt.refreshSecret, {
    expiresIn: config.jwt.refreshExpiresIn,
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

export class AuthService {
  /**
   * POST /auth/register
   */
  async register(input: RegisterInput) {
    const email = normalizeEmail(input.email);
    const username = normalizeUsername(input.username);

    const exists = await prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
      select: { id: true },
    });
    if (exists) throw new AppError("Email or username already in use", 409);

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
    try {
      await sendVerificationEmail(user.email, verifyUrl, user.displayName);
    } catch (error) {
      console.error("Failed to send verification email:", error);
    }

    // issue tokens immediately on register (common UX)
    const accessToken = signAccessToken(user.id);

    const refreshRecord = await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: crypto.randomUUID(),
        // match your refreshExpiresIn roughly; using 7 days default per config
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      },
    });

    const refreshToken = signRefreshToken(user.id, refreshRecord.id);

    try {
      await ensureSuperuserConnectionsForUser(user.id);
    } catch (error) {
      console.error("Failed to link superuser follows:", error);
    }

    // Provision Matrix identity for newly registered users.
    // Keep signup resilient if Matrix is temporarily unavailable.
    try {
      await getMatrixAccessForUser(user.id);
    } catch (error) {
      console.error("Failed to provision Matrix user on register:", error);
    }

    return {
      user: sanitizeUser(user),
      accessToken,
      refreshToken,
    };
  }

  /**
   * POST /auth/login
   */
  async login(input: LoginInput) {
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

    const accessToken = signAccessToken(user.id);

    const refreshRecord = await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: crypto.randomUUID(),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      },
    });

    const refreshToken = signRefreshToken(user.id, refreshRecord.id);

    return {
      user: sanitizeUser(user),
      accessToken,
      refreshToken,
    };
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

    const accessToken = signAccessToken(userId);

    // optional: rotate refresh token (more secure) — keeping simple unless you want rotation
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
      return { ok: true };
    }

    await prisma.refreshToken.deleteMany({ where: { userId } });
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
    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true },
    });
    await prisma.emailVerificationToken.delete({ where: { token } });

    const accessToken = signAccessToken(user.id);
    const refreshRecord = await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: crypto.randomUUID(),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      },
    });
    const refreshToken = signRefreshToken(user.id, refreshRecord.id);

    return {
      user: sanitizeUser(user),
      accessToken,
      refreshToken,
    };
  }
}

export const authService = new AuthService();
