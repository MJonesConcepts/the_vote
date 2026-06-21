import assert from "node:assert/strict";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import prisma from "../src/config/database.js";
import { adminUserService } from "../src/services/admin-user.service.js";
import { authService } from "../src/services/auth.service.js";

const suffix = crypto.randomBytes(8).toString("hex");
let passwordHash = "";

const cleanEmail = `reset-clean-${suffix}@test.iswi.local`;
const blockedEmail = `reset-blocked-${suffix}@test.iswi.local`;
const superEmail = `reset-super-${suffix}@test.iswi.local`;

async function createUser(email: string, username: string, role = "USER") {
  return prisma.user.create({
    data: {
      email,
      username,
      displayName: username,
      password: passwordHash,
      role,
      emailVerified: true,
    },
  });
}

async function cleanup() {
  const users = await prisma.user.findMany({
    where: { email: { in: [cleanEmail, blockedEmail, superEmail] } },
    select: { id: true },
  });
  const ids = users.map((user) => user.id);
  if (!ids.length) return;

  await prisma.post.deleteMany({ where: { authorId: { in: ids } } });
  await prisma.zkidProofAuditEvent.deleteMany({ where: { userId: { in: ids } } });
  await prisma.zkidProofAuditEvent.deleteMany({ where: { identity: { userId: { in: ids } } } });
  await prisma.zkidSession.deleteMany({ where: { identity: { userId: { in: ids } } } });
  await prisma.zkidIdentity.deleteMany({ where: { userId: { in: ids } } });
  await prisma.refreshToken.deleteMany({ where: { userId: { in: ids } } });
  await prisma.emailVerificationToken.deleteMany({ where: { userId: { in: ids } } });
  await prisma.notification.deleteMany({ where: { OR: [{ receiverId: { in: ids } }, { senderId: { in: ids } }] } });
  await prisma.follow.deleteMany({ where: { OR: [{ followerId: { in: ids } }, { followingId: { in: ids } }] } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

async function main() {
  try {
    passwordHash = await bcrypt.hash("AdminResetTest123", 4);
    await cleanup();

    const cleanUser = await createUser(cleanEmail, `reset_clean_${suffix}`);
    const blockedUser = await createUser(blockedEmail, `reset_blocked_${suffix}`);
    const superUser = await createUser(superEmail, `reset_super_${suffix}`, "SUPERUSER");

    await prisma.emailVerificationToken.create({
      data: {
        userId: cleanUser.id,
        token: `verify-${suffix}`,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prisma.refreshToken.create({
      data: {
        userId: cleanUser.id,
        token: `refresh-${suffix}`,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const identity = await prisma.zkidIdentity.create({
      data: {
        userId: cleanUser.id,
        nullifier: `0x${crypto.randomBytes(16).toString("hex")}`,
        commitment: `0x${crypto.randomBytes(16).toString("hex")}`,
        helperData: `0x${crypto.randomBytes(16).toString("hex")}`,
        nationality: "ZA",
        region: "Gauteng",
      },
    });
    await prisma.zkidSession.create({
      data: {
        identityId: identity.id,
        challengeId: `session-${suffix}`,
        lastActivityAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prisma.follow.create({ data: { followerId: cleanUser.id, followingId: superUser.id } });
    await prisma.follow.create({ data: { followerId: superUser.id, followingId: cleanUser.id } });
    await prisma.notification.create({
      data: {
        receiverId: cleanUser.id,
        senderId: superUser.id,
        type: "TEST",
        body: "reset test",
      },
    });

    await prisma.post.create({
      data: {
        authorId: blockedUser.id,
        content: "This interaction must block reset/delete.",
        mediaUrls: [],
        mediaTypes: [],
      },
    });

    const cleanReadiness = await adminUserService.getDeletionReadiness(cleanEmail);
    assert.equal(cleanReadiness.canDelete, true);
    assert.deepEqual(cleanReadiness.blockers, []);

    const blockedReadiness = await adminUserService.getDeletionReadiness(blockedEmail);
    assert.equal(blockedReadiness.canDelete, false);
    assert.ok(blockedReadiness.blockers.some((blocker) => blocker.startsWith("posts:")));

    await assert.rejects(
      () => adminUserService.deleteReusableTestUser(blockedEmail),
      /User has interactions/
    );
    await assert.rejects(
      () => adminUserService.deleteReusableTestUser(superEmail),
      /Superuser accounts cannot be deleted/
    );

    const normalPolicy = await authService.getLoginPolicy(cleanEmail);
    const superPolicy = await authService.getLoginPolicy(superEmail);
    assert.equal(normalPolicy.zkidRequired, true);
    assert.equal(superPolicy.zkidRequired, false);

    const deleteResult = await adminUserService.deleteReusableTestUser(cleanEmail);
    assert.equal(deleteResult.deleted, true);
    assert.equal(deleteResult.reusableEmail, cleanEmail);
    assert.equal(deleteResult.reusableUsername, cleanUser.username);

    const deleted = await prisma.user.findUnique({ where: { id: cleanUser.id } });
    assert.equal(deleted, null);
    assert.equal(await prisma.refreshToken.count({ where: { userId: cleanUser.id } }), 0);
    assert.equal(await prisma.emailVerificationToken.count({ where: { userId: cleanUser.id } }), 0);
    assert.equal(await prisma.zkidIdentity.count({ where: { userId: cleanUser.id } }), 0);
    assert.equal(await prisma.follow.count({ where: { OR: [{ followerId: cleanUser.id }, { followingId: cleanUser.id }] } }), 0);
    assert.equal(await prisma.notification.count({ where: { OR: [{ receiverId: cleanUser.id }, { senderId: cleanUser.id }] } }), 0);

    const reusedSignup = await authService.register({
      email: cleanEmail,
      username: cleanUser.username,
      displayName: "Reused Reset User",
      location: "Cape Town",
      timeZone: "Africa/Johannesburg",
      password: "AdminResetTest123",
    });
    assert.equal(reusedSignup.pending, true);
    const reusedUser = await prisma.user.findUnique({ where: { email: cleanEmail } });
    assert.equal(reusedUser?.username, cleanUser.username);

    console.log("Admin user reset checks passed");
  } finally {
    await cleanup();
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

