import { Request, Response, NextFunction } from "express";
import * as jwt from "jsonwebtoken";
import type { Secret, SignOptions } from "jsonwebtoken";

import config from "../config/index.js";
import prisma from "../config/database.js";
import { JWTPayload } from "../types/index.js";
import { AppError } from "../utils/helpers.js";
import { getAuthOnboardingPolicy, isLegacyAuthorizedUser, requiresIdentityReview, requiresZkid } from "../services/auth-onboarding-policy.service.js";

/**
 * Force correct runtime + TS types for secrets/options
 * (fixes: "secretOrPrivateKey: null" + expiresIn typing issues)
 */
const JWT_SECRET: Secret = (() => {
  const s = config.jwt.secret;
  if (!s) throw new Error("Missing config.jwt.secret");
  return s as Secret;
})();

const JWT_REFRESH_SECRET: Secret = (() => {
  const s = config.jwt.refreshSecret;
  if (!s) throw new Error("Missing config.jwt.refreshSecret");
  return s as Secret;
})();

const ACCESS_EXPIRES_IN: SignOptions["expiresIn"] =
  config.jwt.expiresIn as unknown as SignOptions["expiresIn"];

const REFRESH_EXPIRES_IN: SignOptions["expiresIn"] =
  config.jwt.refreshExpiresIn as unknown as SignOptions["expiresIn"];

async function assertActiveRefreshSession(decoded: JWTPayload): Promise<void> {
  if (!decoded.tokenId) return;

  const session = await prisma.refreshToken.findFirst({
    where: {
      id: decoded.tokenId,
      userId: decoded.userId,
      expiresAt: { gt: new Date() },
    },
    select: { id: true },
  });

  if (!session) throw new AppError("Session revoked", 401);
}

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AppError("No token provided", 401);
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(token, JWT_SECRET) as JWTPayload;
    await assertActiveRefreshSession(decoded);

    // Verify user still exists
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, email: true, username: true, role: true, suspendedAt: true },
    });

    if (!user) {
      throw new AppError("User not found", 401);
    }

    if (user.suspendedAt) {
      throw new AppError("This account is suspended. Please contact admin to resolve the issue.", 403, "ACCOUNT_SUSPENDED");
    }

    req.user = {
      userId: user.id,
      email: user.email,
      username: user.username,
      role: (user as any).role,
    };

    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ success: false, message: "Invalid token" });
      return;
    }
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({ success: false, message: "Token expired" });
      return;
    }
    next(error);
  }
};

// Optional authentication - doesn't fail if no token
export const optionalAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return next();
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET) as JWTPayload;
    await assertActiveRefreshSession(decoded);

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, email: true, username: true, role: true, suspendedAt: true },
    });

    if (user && !user.suspendedAt) {
      req.user = {
        userId: user.id,
        email: user.email,
        username: user.username,
        role: (user as any).role,
      };
    }

    next();
  } catch {
    next();
  }
};

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const requireApprovedIdentityForMutations = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AppError("No token provided", 401);
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET) as JWTPayload;
    await assertActiveRefreshSession(decoded);

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        username: true,
        role: true,
        emailVerified: true,
        identityVerificationStatus: true,
        identityVerifiedAt: true,
        createdAt: true,
        suspendedAt: true,
      },
    });

    if (!user) throw new AppError("User not found", 401);
    if (user.suspendedAt) {
      throw new AppError("This account is suspended. Please contact admin to resolve the issue.", 403, "ACCOUNT_SUSPENDED");
    }

    req.user = {
      userId: user.id,
      email: user.email,
      username: user.username,
      role: (user as any).role,
    };

    if (user.role === "SUPERUSER") {
      next();
      return;
    }

    if (!user.emailVerified) {
      throw new AppError("Email verification is required before you can interact.", 403, "EMAIL_NOT_VERIFIED");
    }

    const onboardingPolicy = await getAuthOnboardingPolicy();
    if (isLegacyAuthorizedUser(user, onboardingPolicy) || !requiresIdentityReview(onboardingPolicy)) {
      next();
      return;
    }

    if (user.identityVerificationStatus !== "APPROVED" || !user.identityVerifiedAt) {
      throw new AppError(
        "Identity verification must be submitted and approved before you can interact.",
        403,
        "IDENTITY_REVIEW_REQUIRED",
        { identityVerificationStatus: user.identityVerificationStatus }
      );
    }

    if (requiresZkid(onboardingPolicy)) {
      const identity = await prisma.zkidIdentity.findFirst({
        where: { userId: user.id, status: "ACTIVE", revokedAt: null },
        select: { id: true },
      });
      if (!identity) {
        throw new AppError(
          "Biometric ZKID setup is required before you can interact.",
          403,
          "ZKID_SETUP_REQUIRED"
        );
      }
    }

    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ success: false, message: "Invalid token" });
      return;
    }
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({ success: false, message: "Token expired" });
      return;
    }
    next(error);
  }
};

// Generate tokens
export const generateTokens = (payload: JWTPayload) => {
  const accessToken = jwt.sign(payload, JWT_SECRET, {
    expiresIn: ACCESS_EXPIRES_IN,
  });

  const refreshToken = jwt.sign(payload, JWT_REFRESH_SECRET, {
    expiresIn: REFRESH_EXPIRES_IN,
  });

  return { accessToken, refreshToken };
};

// Verify refresh token
export const verifyRefreshToken = (token: string): JWTPayload => {
  return jwt.verify(token, JWT_REFRESH_SECRET) as JWTPayload;
};
