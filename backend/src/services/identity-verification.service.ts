import prisma from "../config/database.js";
import { blockchain } from "./blockchain.service.js";

export const IDENTITY_VERIFICATION_STATUSES = [
  "NOT_STARTED",
  "PENDING",
  "APPROVED",
  "REJECTED",
  "EXPIRED",
  "REVOKED",
] as const;

export type IdentityVerificationStatus = (typeof IDENTITY_VERIFICATION_STATUSES)[number];

export const IDENTITY_VERIFICATION_EVIDENCE_TYPES = [
  "ID_FRONT",
  "ID_BACK",
  "SELFIE_VIDEO_WITH_ID",
  "ADDRESS_PROOF",
  "OTHER",
] as const;

export type IdentityVerificationEvidenceType =
  (typeof IDENTITY_VERIFICATION_EVIDENCE_TYPES)[number];

export type VoiceActionUser = {
  role?: string | null;
  emailVerified?: boolean | null;
  identityVerificationStatus?: string | null;
  identityVerifiedAt?: Date | string | null;
};

export function isIdentityApproved(user?: VoiceActionUser | null): boolean {
  return Boolean(
    user?.identityVerificationStatus === "APPROVED" &&
      user.identityVerifiedAt
  );
}

export function canUseVoiceActions(user?: VoiceActionUser | null): boolean {
  if (!user) return false;
  if (user.role === "SUPERUSER") return false;
  return Boolean(user.emailVerified && isIdentityApproved(user));
}

export function canPassIdentityVerificationGate(
  user?: VoiceActionUser | null
): boolean {
  if (!user) return false;
  if (user.role === "SUPERUSER") return true;
  return Boolean(user.emailVerified && isIdentityApproved(user));
}

export function recordIdentityInteractionLockOnChain(
  userId: string,
  status: IdentityVerificationStatus,
  reason: string,
  options: { caseId?: string; actorId?: string; effectiveAt?: string } = {}
): void {
  const eventOptions = {
    caseId: options.caseId,
    actorId: options.actorId,
    effectiveAt: options.effectiveAt,
  };

  if (status === "APPROVED") {
    blockchain.identityInteractionsUnlocked(userId, status, reason, eventOptions);
    return;
  }

  blockchain.identityInteractionsLocked(userId, status, reason, eventOptions);
}

export async function getIdentityVerificationSummary(userId: string) {
  const [user, activeCase] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        emailVerified: true,
        identityVerificationStatus: true,
        identityVerifiedAt: true,
        identityRejectedAt: true,
        identityReviewRequiredAt: true,
        ageVerified: true,
        ageOver18: true,
        regionVerified: true,
        verifiedRegion: true,
        verifiedNationality: true,
        role: true,
      },
    }),
    prisma.identityVerificationCase.findFirst({
      where: { userId, status: { in: ["DRAFT", "PENDING", "REJECTED"] } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        submittedAt: true,
        reviewedAt: true,
        decisionReason: true,
        expiresAt: true,
      },
    }),
  ]);

  return {
    user,
    activeCase,
    canPassIdentityVerificationGate: canPassIdentityVerificationGate(user),
    canUseVoiceActions: canUseVoiceActions(user),
  };
}
