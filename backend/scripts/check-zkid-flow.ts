import assert from "node:assert/strict";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import prisma from "../src/config/database.js";
import config from "../src/config/index.js";
import { zkidService } from "../src/services/zkid.service.js";

const suffix = crypto.randomBytes(8).toString("hex");
const nullifier = `0x${suffix}${suffix}`;
const commitment = `0x${crypto.randomBytes(16).toString("hex")}`;
const helperData = `0x${crypto.randomBytes(16).toString("hex")}`;
const email = `zkid-flow-${suffix}@example.test`;
const username = `zkidflow${suffix}`;

async function main() {
  let userId = "";
  try {
    const user = await prisma.user.create({
      data: {
        email,
        username,
        displayName: "ZKID Flow Test",
        password: "not-used",
        emailVerified: true,
      },
      select: { id: true },
    });
    userId = user.id;
    const setupToken = jwt.sign({ userId, purpose: "zkid_setup" }, config.jwt.secret, { expiresIn: "30m" });

    const enrollmentChallenge = await zkidService.createEnrollmentChallenge({
      deviceAttestation: "test-attestation-token",
      platform: "android",
    });

    assert.match(enrollmentChallenge.challengeId, /^enroll_/);

    const identity = await zkidService.submitEnrollment({
      setupToken,
      nullifier,
      commitment,
      proof: { placeholder: true },
      publicSignals: ["1"],
      nationality: "za",
      region: "Gauteng",
      helperData,
      challengeId: enrollmentChallenge.challengeId,
    });

    assert.equal(identity.nullifier, nullifier);
    assert.equal(identity.identityLayer, 1);

    const linkedIdentity = await prisma.zkidIdentity.findUnique({
      where: { nullifier },
      select: { userId: true },
    });
    assert.equal(linkedIdentity?.userId, userId);

    const sessionChallenge = await zkidService.createSessionChallenge(nullifier);
    assert.match(sessionChallenge.challengeId, /^session_/);

    const session = await zkidService.verifySession({
      nullifier,
      proof: { placeholder: true },
      publicSignals: ["1"],
      challengeId: sessionChallenge.challengeId,
      timestamp: Date.now(),
    });

    assert.match(session.zkidSessionToken, /^zkid_/);

    const activity = await zkidService.recordActivity(session.zkidSessionToken, Date.now());
    assert.ok(activity.expiresAt instanceof Date);

    const logout = await zkidService.logout(session.zkidSessionToken);
    assert.deepEqual(logout, { revoked: true });

    console.log("ZKID local flow checks passed");
  } finally {
    await prisma.zkidProofAuditEvent.deleteMany({
      where: {
        OR: [
          { challengeId: { startsWith: "enroll_" } },
          { challengeId: { startsWith: "session_" } },
        ],
      },
    });
    await prisma.zkidSession.deleteMany({
      where: { identity: { nullifier } },
    });
    await prisma.zkidIdentity.deleteMany({
      where: { nullifier },
    });
    if (userId) await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
