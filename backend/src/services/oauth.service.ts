import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import prisma from "../config/database.js";
import config from "../config/index.js";
import { sanitizeUser } from "../utils/helpers.js";
import { ensureSuperuserConnectionsForUser } from "../utils/superuser.js";
import { blockchain } from "./blockchain.service.js";

function signAccessToken(userId: string, tokenId: string) {
  return jwt.sign({ userId, tokenId }, config.jwt.secret, { expiresIn: config.jwt.expiresIn });
}

function signRefreshToken(userId: string, tokenId: string) {
  return jwt.sign({ userId, tokenId }, config.jwt.refreshSecret, { expiresIn: config.jwt.refreshExpiresIn });
}

export async function findOrCreateOAuthUser(profile: {
  provider: "google" | "github";
  providerId: string;
  email: string | null;
  displayName: string;
  avatar?: string | null;
}) {
  const { provider, providerId, email, displayName, avatar } = profile;

  // Try find by provider ID first
  const providerField = provider === "google" ? "googleId" : "githubId";

  let user = await (prisma.user as any).findFirst({
    where: { [providerField]: providerId },
  });

  if (!user && email) {
    user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      // Link provider to existing account
      await (prisma.user as any).update({
        where: { id: user.id },
        data: { [providerField]: providerId, emailVerified: true },
      });
    }
  }

  if (!user) {
    // Create new user
    const baseUsername = (email?.split("@")[0] ?? displayName)
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "")
      .slice(0, 20);

    let username = baseUsername || "user";
    let suffix = 0;
    while (await prisma.user.findUnique({ where: { username } })) {
      suffix++;
      username = `${baseUsername}${suffix}`;
    }

    user = await prisma.user.create({
      data: {
        email: email ?? `${providerId}@${provider}.oauth`,
        username,
        displayName: displayName || username,
        password: crypto.randomBytes(32).toString("hex"),
        emailVerified: true,
        avatar: avatar ?? undefined,
        [providerField]: providerId,
      } as any,
    });

    try {
      await ensureSuperuserConnectionsForUser(user.id);
    } catch {
      // ignore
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
    method: `${provider}_oauth`,
    sessionId: refreshRecord.id,
  });

  return { user: sanitizeUser(user), accessToken, refreshToken };
}
