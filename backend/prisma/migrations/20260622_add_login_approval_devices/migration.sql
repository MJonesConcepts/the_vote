-- CreateTable
CREATE TABLE "UserDevice" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "zkidIdentityId" TEXT,
    "platform" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "deviceName" TEXT,
    "appInstanceId" TEXT,
    "pushToken" TEXT,
    "pushProvider" TEXT NOT NULL DEFAULT 'FCM',
    "attestationHash" TEXT,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginApprovalChallenge" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "deviceId" TEXT,
    "challengeTokenHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "requestedFromIp" TEXT,
    "requestedUserAgent" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoginApprovalChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserDevice_userId_deviceId_key" ON "UserDevice"("userId", "deviceId");
CREATE INDEX "UserDevice_userId_idx" ON "UserDevice"("userId");
CREATE INDEX "UserDevice_zkidIdentityId_idx" ON "UserDevice"("zkidIdentityId");
CREATE INDEX "UserDevice_pushToken_idx" ON "UserDevice"("pushToken");
CREATE INDEX "UserDevice_revokedAt_idx" ON "UserDevice"("revokedAt");

-- CreateIndex
CREATE UNIQUE INDEX "LoginApprovalChallenge_challengeTokenHash_key" ON "LoginApprovalChallenge"("challengeTokenHash");
CREATE INDEX "LoginApprovalChallenge_userId_idx" ON "LoginApprovalChallenge"("userId");
CREATE INDEX "LoginApprovalChallenge_deviceId_idx" ON "LoginApprovalChallenge"("deviceId");
CREATE INDEX "LoginApprovalChallenge_status_idx" ON "LoginApprovalChallenge"("status");
CREATE INDEX "LoginApprovalChallenge_expiresAt_idx" ON "LoginApprovalChallenge"("expiresAt");
CREATE INDEX "LoginApprovalChallenge_consumedAt_idx" ON "LoginApprovalChallenge"("consumedAt");

-- AddForeignKey
ALTER TABLE "UserDevice" ADD CONSTRAINT "UserDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserDevice" ADD CONSTRAINT "UserDevice_zkidIdentityId_fkey" FOREIGN KEY ("zkidIdentityId") REFERENCES "ZkidIdentity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LoginApprovalChallenge" ADD CONSTRAINT "LoginApprovalChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LoginApprovalChallenge" ADD CONSTRAINT "LoginApprovalChallenge_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "UserDevice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
