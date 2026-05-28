ALTER TABLE "Community"
  ADD COLUMN IF NOT EXISTS "requiresApproval" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "minAge" INTEGER,
  ADD COLUMN IF NOT EXISTS "maxAge" INTEGER,
  ADD COLUMN IF NOT EXISTS "allowedNationalities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "allowedRegions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "primerSuperuserId" TEXT;

ALTER TABLE "CommunityMember"
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'APPROVED';

ALTER TABLE "Primer"
  ADD COLUMN IF NOT EXISTS "communityId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Primer_communityId_fkey'
  ) THEN
    ALTER TABLE "Primer"
      ADD CONSTRAINT "Primer_communityId_fkey"
      FOREIGN KEY ("communityId") REFERENCES "Community"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Primer_communityId_idx" ON "Primer"("communityId");
CREATE INDEX IF NOT EXISTS "CommunityMember_status_idx" ON "CommunityMember"("status");
CREATE INDEX IF NOT EXISTS "Community_primerSuperuserId_idx" ON "Community"("primerSuperuserId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Community_primerSuperuserId_fkey'
  ) THEN
    ALTER TABLE "Community"
      ADD CONSTRAINT "Community_primerSuperuserId_fkey"
      FOREIGN KEY ("primerSuperuserId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "region" TEXT,
  ADD COLUMN IF NOT EXISTS "nationality" TEXT,
  ADD COLUMN IF NOT EXISTS "dateOfBirth" TIMESTAMP(3);
