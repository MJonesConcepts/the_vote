ALTER TABLE "User"
  ADD COLUMN "suspendedAt" TIMESTAMP(3),
  ADD COLUMN "suspensionReason" TEXT,
  ADD COLUMN "suspensionExplanation" TEXT,
  ADD COLUMN "suspendedById" TEXT,
  ADD COLUMN "suspensionEmailSentAt" TIMESTAMP(3);