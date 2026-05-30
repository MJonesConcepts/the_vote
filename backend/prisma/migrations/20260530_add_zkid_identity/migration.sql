-- ZKID identity/auth foundation.
-- Do not store raw biometric material, ID images, face vectors, names, dates of birth,
-- document numbers, addresses, or other identity documents in these tables.

CREATE TABLE "ZkidIdentity" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "nullifier" TEXT NOT NULL,
    "commitment" TEXT NOT NULL,
    "helperData" TEXT NOT NULL,
    "nationality" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "identityLayer" INTEGER NOT NULL DEFAULT 1,
    "verificationKeyId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ZkidIdentity_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ZkidSession" (
    "id" TEXT NOT NULL,
    "identityId" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "sessionTokenHash" TEXT,
    "platform" TEXT,
    "deviceAttestationHash" TEXT,
    "lastActivityAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ZkidSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ZkidProofAuditEvent" (
    "id" TEXT NOT NULL,
    "identityId" TEXT,
    "sessionId" TEXT,
    "userId" TEXT,
    "eventType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "verificationKeyId" TEXT,
    "challengeId" TEXT,
    "proofHash" TEXT,
    "publicSignalsHash" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ZkidProofAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ZkidIdentity_nullifier_key" ON "ZkidIdentity"("nullifier");
CREATE INDEX "ZkidIdentity_userId_idx" ON "ZkidIdentity"("userId");
CREATE INDEX "ZkidIdentity_status_idx" ON "ZkidIdentity"("status");
CREATE INDEX "ZkidIdentity_nationality_region_idx" ON "ZkidIdentity"("nationality", "region");

CREATE UNIQUE INDEX "ZkidSession_challengeId_key" ON "ZkidSession"("challengeId");
CREATE UNIQUE INDEX "ZkidSession_sessionTokenHash_key" ON "ZkidSession"("sessionTokenHash");
CREATE INDEX "ZkidSession_identityId_idx" ON "ZkidSession"("identityId");
CREATE INDEX "ZkidSession_expiresAt_idx" ON "ZkidSession"("expiresAt");
CREATE INDEX "ZkidSession_revokedAt_idx" ON "ZkidSession"("revokedAt");

CREATE INDEX "ZkidProofAuditEvent_identityId_idx" ON "ZkidProofAuditEvent"("identityId");
CREATE INDEX "ZkidProofAuditEvent_sessionId_idx" ON "ZkidProofAuditEvent"("sessionId");
CREATE INDEX "ZkidProofAuditEvent_userId_idx" ON "ZkidProofAuditEvent"("userId");
CREATE INDEX "ZkidProofAuditEvent_eventType_status_idx" ON "ZkidProofAuditEvent"("eventType", "status");
CREATE INDEX "ZkidProofAuditEvent_createdAt_idx" ON "ZkidProofAuditEvent"("createdAt");

ALTER TABLE "ZkidIdentity" ADD CONSTRAINT "ZkidIdentity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ZkidSession" ADD CONSTRAINT "ZkidSession_identityId_fkey" FOREIGN KEY ("identityId") REFERENCES "ZkidIdentity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ZkidProofAuditEvent" ADD CONSTRAINT "ZkidProofAuditEvent_identityId_fkey" FOREIGN KEY ("identityId") REFERENCES "ZkidIdentity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ZkidProofAuditEvent" ADD CONSTRAINT "ZkidProofAuditEvent_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ZkidSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ZkidProofAuditEvent" ADD CONSTRAINT "ZkidProofAuditEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
