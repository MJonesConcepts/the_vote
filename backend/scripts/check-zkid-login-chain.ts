import assert from "node:assert/strict";
import fs from "node:fs";
import bcrypt from "bcryptjs";
import prisma from "../src/config/database.js";
import config from "../src/config/index.js";
import { authService } from "../src/services/auth.service.js";
import { blockchain } from "../src/services/blockchain.service.js";

const password = "ZkidLoginChain123";
const identity = { id: "zkid-login-chain-identity" };

function makeUser(passwordHash: string) {
  return {
    id: "zkid-login-chain-user",
    email: "zkid-login-chain@test.iswi.local",
    username: "zkid_login_chain",
    displayName: "ZKID Login Chain Test",
    password: passwordHash,
    emailVerified: true,
    role: "USER",
    identityVerificationStatus: "APPROVED",
    identityVerifiedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    avatar: null,
    bio: null,
    location: null,
    website: null,
    birthDate: null,
    phone: null,
    privacy: "PUBLIC",
    isActive: true,
    lastLoginAt: null,
    deactivatedAt: null,
    deactivatedBy: null,
    deactivationReason: null,
    deletedAt: null,
    deletedBy: null,
    resetAt: null,
    resetBy: null,
    identityReviewRequiredAt: null,
    identityReviewReason: null,
  };
}

function assertChainNodeAcceptsZkidLoginEvent() {
  const server = fs.readFileSync(new URL("../../blockchain-node/src/server.js", import.meta.url), "utf8");
  assert.ok(server.includes("'UZ_LOGON'") || server.includes("\"UZ_LOGON\""), "blockchain-node allowedTypes is missing UZ_LOGON");
  assert.ok(server.includes("'UZ_LOGOFF'") || server.includes("\"UZ_LOGOFF\""), "blockchain-node allowedTypes is missing UZ_LOGOFF");
}

async function main() {
  const originalEnabled = config.zkid.enabled;
  const originalEnrollmentRequired = config.zkid.enrollmentRequired;
  const originalRecorder = blockchain.zkidSignInVerified;
  const originalSignOutRecorder = blockchain.zkidSignOutVerified;
  const originalUserFindFirst = prisma.user.findFirst;
  const originalIdentityFindFirst = prisma.zkidIdentity.findFirst;
  const originalRefreshCreate = prisma.refreshToken.create;
  const originalRefreshCount = prisma.refreshToken.count;
  const originalRefreshDeleteMany = prisma.refreshToken.deleteMany;
  const originalDisconnect = prisma.$disconnect;
  const recorded: Array<{ userId: string; identityId: string; method: string }> = [];
  const recordedSignOuts: Array<{ userId: string; identityId: string | null; method: string }> = [];

  try {
    const user = makeUser(await bcrypt.hash(password, 4));

    config.zkid.enabled = true;
    config.zkid.enrollmentRequired = true;
    blockchain.zkidSignInVerified = ((userId: string, identityId: string, method: string) => {
      recorded.push({ userId, identityId, method });
    }) as typeof blockchain.zkidSignInVerified;
    blockchain.zkidSignOutVerified = ((userId: string, identityId: string | null, method: string) => {
      recordedSignOuts.push({ userId, identityId, method });
    }) as typeof blockchain.zkidSignOutVerified;

    prisma.user.findFirst = (async () => user) as typeof prisma.user.findFirst;
    prisma.zkidIdentity.findFirst = (async () => identity) as typeof prisma.zkidIdentity.findFirst;
    prisma.refreshToken.create = (async () => ({ id: "refresh-token-id" })) as typeof prisma.refreshToken.create;
    prisma.refreshToken.count = (async () => 0) as typeof prisma.refreshToken.count;
    prisma.refreshToken.deleteMany = (async () => ({ count: 1 })) as typeof prisma.refreshToken.deleteMany;
    prisma.$disconnect = (async () => undefined) as typeof prisma.$disconnect;

    const result = await authService.login({ emailOrUsername: user.email, password });
    assert.equal(result.user.id, user.id);
    assert.ok(result.accessToken);
    assert.ok(result.refreshToken);
    assert.deepEqual(recorded, [{ userId: user.id, identityId: identity.id, method: "password_plus_zkid" }]);
    await authService.logout(user.id);
    assert.deepEqual(recordedSignOuts, [{ userId: user.id, identityId: null, method: "all_sessions_logout" }]);

    console.log("ZKID login chain recording checks passed");
  } finally {
    blockchain.zkidSignInVerified = originalRecorder;
    blockchain.zkidSignOutVerified = originalSignOutRecorder;
    config.zkid.enabled = originalEnabled;
    config.zkid.enrollmentRequired = originalEnrollmentRequired;
    prisma.user.findFirst = originalUserFindFirst;
    prisma.zkidIdentity.findFirst = originalIdentityFindFirst;
    prisma.refreshToken.create = originalRefreshCreate;
    prisma.refreshToken.count = originalRefreshCount;
    prisma.refreshToken.deleteMany = originalRefreshDeleteMany;
    prisma.$disconnect = originalDisconnect;
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
