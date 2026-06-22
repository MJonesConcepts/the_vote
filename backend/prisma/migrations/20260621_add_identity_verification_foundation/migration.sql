-- Identity verification and passkey foundation for ZKID onboarding.
-- Raw identity media is stored outside the database; this migration stores metadata,
-- review decisions, audit events, and passkey public credential data only.

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "identityVerificationStatus" TEXT NOT NULL DEFAULT 'NOT_STARTED',
  ADD COLUMN IF NOT EXISTS "identityVerifiedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "identityRejectedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "identityReviewRequiredAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "ageVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "ageOver18" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "regionVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "verifiedRegion" TEXT,
  ADD COLUMN IF NOT EXISTS "verifiedNationality" TEXT;

CREATE TABLE IF NOT EXISTS "IdentityVerificationCase" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "submittedAt" TIMESTAMP(3),
  "reviewedAt" TIMESTAMP(3),
  "reviewedById" TEXT,
  "decisionReason" TEXT,
  "riskFlags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "IdentityVerificationCase_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "IdentityVerificationEvidence" (
  "id" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "sha256" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "scanStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "retentionDeleteAt" TIMESTAMP(3),
  "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "IdentityVerificationEvidence_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "IdentityVerificationAuditEvent" (
  "id" TEXT NOT NULL,
  "caseId" TEXT,
  "userId" TEXT,
  "actorId" TEXT,
  "eventType" TEXT NOT NULL,
  "metadata" JSONB,
  "ipHash" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "IdentityVerificationAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "WebAuthnCredential" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "credentialId" TEXT NOT NULL,
  "publicKey" TEXT NOT NULL,
  "counter" INTEGER NOT NULL DEFAULT 0,
  "transports" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "deviceType" TEXT,
  "backedUp" BOOLEAN NOT NULL DEFAULT false,
  "userVerified" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "WebAuthnCredential_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "WebAuthnChallenge" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "challenge" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WebAuthnChallenge_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "User_identityVerificationStatus_idx" ON "User"("identityVerificationStatus");
CREATE INDEX IF NOT EXISTS "User_verifiedRegion_idx" ON "User"("verifiedRegion");
CREATE INDEX IF NOT EXISTS "IdentityVerificationCase_userId_idx" ON "IdentityVerificationCase"("userId");
CREATE INDEX IF NOT EXISTS "IdentityVerificationCase_status_submittedAt_idx" ON "IdentityVerificationCase"("status", "submittedAt");
CREATE INDEX IF NOT EXISTS "IdentityVerificationCase_reviewedById_idx" ON "IdentityVerificationCase"("reviewedById");
CREATE INDEX IF NOT EXISTS "IdentityVerificationCase_expiresAt_idx" ON "IdentityVerificationCase"("expiresAt");
CREATE UNIQUE INDEX IF NOT EXISTS "IdentityVerificationEvidence_caseId_type_sha256_key" ON "IdentityVerificationEvidence"("caseId", "type", "sha256");
CREATE INDEX IF NOT EXISTS "IdentityVerificationEvidence_caseId_idx" ON "IdentityVerificationEvidence"("caseId");
CREATE INDEX IF NOT EXISTS "IdentityVerificationEvidence_type_idx" ON "IdentityVerificationEvidence"("type");
CREATE INDEX IF NOT EXISTS "IdentityVerificationEvidence_scanStatus_idx" ON "IdentityVerificationEvidence"("scanStatus");
CREATE INDEX IF NOT EXISTS "IdentityVerificationEvidence_retentionDeleteAt_idx" ON "IdentityVerificationEvidence"("retentionDeleteAt");
CREATE INDEX IF NOT EXISTS "IdentityVerificationAuditEvent_caseId_idx" ON "IdentityVerificationAuditEvent"("caseId");
CREATE INDEX IF NOT EXISTS "IdentityVerificationAuditEvent_userId_idx" ON "IdentityVerificationAuditEvent"("userId");
CREATE INDEX IF NOT EXISTS "IdentityVerificationAuditEvent_actorId_idx" ON "IdentityVerificationAuditEvent"("actorId");
CREATE INDEX IF NOT EXISTS "IdentityVerificationAuditEvent_eventType_idx" ON "IdentityVerificationAuditEvent"("eventType");
CREATE INDEX IF NOT EXISTS "IdentityVerificationAuditEvent_createdAt_idx" ON "IdentityVerificationAuditEvent"("createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "WebAuthnCredential_credentialId_key" ON "WebAuthnCredential"("credentialId");
CREATE INDEX IF NOT EXISTS "WebAuthnCredential_userId_idx" ON "WebAuthnCredential"("userId");
CREATE INDEX IF NOT EXISTS "WebAuthnCredential_revokedAt_idx" ON "WebAuthnCredential"("revokedAt");
CREATE UNIQUE INDEX IF NOT EXISTS "WebAuthnChallenge_challenge_key" ON "WebAuthnChallenge"("challenge");
CREATE INDEX IF NOT EXISTS "WebAuthnChallenge_userId_idx" ON "WebAuthnChallenge"("userId");
CREATE INDEX IF NOT EXISTS "WebAuthnChallenge_purpose_idx" ON "WebAuthnChallenge"("purpose");
CREATE INDEX IF NOT EXISTS "WebAuthnChallenge_expiresAt_idx" ON "WebAuthnChallenge"("expiresAt");
CREATE INDEX IF NOT EXISTS "WebAuthnChallenge_consumedAt_idx" ON "WebAuthnChallenge"("consumedAt");

ALTER TABLE "IdentityVerificationCase"
  ADD CONSTRAINT "IdentityVerificationCase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IdentityVerificationCase"
  ADD CONSTRAINT "IdentityVerificationCase_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "IdentityVerificationEvidence"
  ADD CONSTRAINT "IdentityVerificationEvidence_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "IdentityVerificationCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IdentityVerificationAuditEvent"
  ADD CONSTRAINT "IdentityVerificationAuditEvent_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "IdentityVerificationCase"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "IdentityVerificationAuditEvent"
  ADD CONSTRAINT "IdentityVerificationAuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "WebAuthnCredential"
  ADD CONSTRAINT "WebAuthnCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WebAuthnChallenge"
  ADD CONSTRAINT "WebAuthnChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
