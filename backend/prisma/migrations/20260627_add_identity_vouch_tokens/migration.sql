CREATE TABLE IF NOT EXISTS "IdentityVouchToken" (
  "id" TEXT NOT NULL,
  "voucherId" TEXT NOT NULL,
  "targetEmail" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "caseId" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "redeemedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "revokedReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "IdentityVouchToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "IdentityVouchToken_tokenHash_key" ON "IdentityVouchToken"("tokenHash");
CREATE INDEX IF NOT EXISTS "IdentityVouchToken_voucherId_idx" ON "IdentityVouchToken"("voucherId");
CREATE INDEX IF NOT EXISTS "IdentityVouchToken_targetEmail_idx" ON "IdentityVouchToken"("targetEmail");
CREATE INDEX IF NOT EXISTS "IdentityVouchToken_status_expiresAt_idx" ON "IdentityVouchToken"("status", "expiresAt");
CREATE INDEX IF NOT EXISTS "IdentityVouchToken_caseId_idx" ON "IdentityVouchToken"("caseId");

ALTER TABLE "IdentityVouchToken"
  ADD CONSTRAINT "IdentityVouchToken_voucherId_fkey"
  FOREIGN KEY ("voucherId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IdentityVouchToken"
  ADD CONSTRAINT "IdentityVouchToken_caseId_fkey"
  FOREIGN KEY ("caseId") REFERENCES "IdentityVerificationCase"("id") ON DELETE SET NULL ON UPDATE CASCADE;