import crypto from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

import prisma from "../config/database.js";
import { AppError } from "../utils/helpers.js";
import { blockchain } from "./blockchain.service.js";
import {
  sendIdentityVerificationApprovedEmail,
  sendIdentityVerificationRejectedEmail,
} from "./email.service.js";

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

const IDENTITY_CASE_ACTIVE_STATUSES = ["DRAFT", "PENDING", "REJECTED"];
const DEFAULT_STORAGE_ROOT = path.resolve(process.cwd(), "private", "identity-evidence");
const STORAGE_ROOT = path.resolve(
  process.env.IDENTITY_VERIFICATION_STORAGE_ROOT || DEFAULT_STORAGE_ROOT
);
const MAX_CASE_BYTES = 120 * 1024 * 1024;

const EVIDENCE_MIME_ALLOWLIST: Record<IdentityVerificationEvidenceType, string[]> = {
  ID_FRONT: ["image/jpeg", "image/png", "application/pdf"],
  ID_BACK: ["image/jpeg", "image/png", "application/pdf"],
  SELFIE_VIDEO_WITH_ID: ["video/mp4", "video/quicktime", "video/webm"],
  ADDRESS_PROOF: ["image/jpeg", "image/png", "application/pdf"],
  OTHER: ["image/jpeg", "image/png", "application/pdf"],
};

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "application/pdf": ".pdf",
  "video/mp4": ".mp4",
  "video/quicktime": ".mov",
  "video/webm": ".webm",
};

export type VoiceActionUser = {
  role?: string | null;
  emailVerified?: boolean | null;
  identityVerificationStatus?: string | null;
  identityVerifiedAt?: Date | string | null;
};

export type IdentityEvidenceUpload = {
  type: IdentityVerificationEvidenceType;
  buffer: Buffer;
  mimeType: string;
  originalName?: string;
  actorIpHash?: string;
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

export function hashAuditValue(value?: string | null): string | undefined {
  if (!value) return undefined;
  return crypto.createHash("sha256").update(value).digest("hex");
}

function assertEvidenceType(type: string): asserts type is IdentityVerificationEvidenceType {
  if (!IDENTITY_VERIFICATION_EVIDENCE_TYPES.includes(type as IdentityVerificationEvidenceType)) {
    throw new AppError("Unsupported identity evidence type", 400);
  }
}

function hasValidSignature(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === "image/jpeg") return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimeType === "application/pdf") return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  if (mimeType === "video/mp4" || mimeType === "video/quicktime") return buffer.length > 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp";
  if (mimeType === "video/webm") return buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  return false;
}

async function ensurePrivateStorageRoot() {
  await fs.mkdir(STORAGE_ROOT, { recursive: true });
}

function buildStorageKey(userId: string, caseId: string, evidenceId: string, mimeType: string) {
  const ext = EXTENSION_BY_MIME[mimeType] || ".bin";
  return path.join(userId, caseId, `${evidenceId}${ext}`);
}

async function writeEvidenceFile(storageKey: string, buffer: Buffer) {
  const targetPath = path.resolve(STORAGE_ROOT, storageKey);
  if (!targetPath.startsWith(`${STORAGE_ROOT}${path.sep}`)) {
    throw new AppError("Invalid evidence storage path", 400);
  }
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, buffer, { flag: "wx" });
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
      where: { userId, status: { in: IDENTITY_CASE_ACTIVE_STATUSES } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        submittedAt: true,
        reviewedAt: true,
        decisionReason: true,
        expiresAt: true,
        evidence: {
          orderBy: { uploadedAt: "asc" },
          select: {
            id: true,
            type: true,
            sha256: true,
            mimeType: true,
            sizeBytes: true,
            scanStatus: true,
            uploadedAt: true,
          },
        },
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

export async function createOrResumeIdentityVerificationCase(userId: string, ipHash?: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, emailVerified: true, identityVerificationStatus: true },
  });
  if (!user) throw new AppError("User not found", 404);
  if (!user.emailVerified) throw new AppError("Email verification is required before identity verification", 403);
  if (user.identityVerificationStatus === "APPROVED") throw new AppError("Identity is already approved", 400);

  const existing = await prisma.identityVerificationCase.findFirst({
    where: { userId, status: { in: ["DRAFT", "REJECTED"] } },
    orderBy: { createdAt: "desc" },
  });

  if (existing) return existing;

  const created = await prisma.identityVerificationCase.create({
    data: {
      userId,
      status: "DRAFT",
      auditEvents: {
        create: {
          userId,
          actorId: userId,
          eventType: "CASE_CREATED",
          ipHash,
        },
      },
    },
  });

  recordIdentityInteractionLockOnChain(userId, "NOT_STARTED", "identity_case_created", {
    caseId: created.id,
    actorId: userId,
  });

  return created;
}

export async function uploadIdentityEvidence(
  userId: string,
  caseId: string,
  upload: IdentityEvidenceUpload
) {
  assertEvidenceType(upload.type);
  const allowedMimes = EVIDENCE_MIME_ALLOWLIST[upload.type];
  if (!allowedMimes.includes(upload.mimeType)) {
    throw new AppError("File type is not allowed for this evidence", 400);
  }
  if (!hasValidSignature(upload.buffer, upload.mimeType)) {
    throw new AppError("Uploaded file content does not match the declared file type", 400);
  }

  const identityCase = await prisma.identityVerificationCase.findFirst({
    where: { id: caseId, userId },
    select: { id: true, status: true },
  });
  if (!identityCase) throw new AppError("Identity verification case not found", 404);
  if (identityCase.status !== "DRAFT" && identityCase.status !== "REJECTED") {
    throw new AppError("Evidence can only be uploaded before submission", 400);
  }

  const existingSize = await prisma.identityVerificationEvidence.aggregate({
    where: { caseId },
    _sum: { sizeBytes: true },
  });
  if ((existingSize._sum.sizeBytes ?? 0) + upload.buffer.length > MAX_CASE_BYTES) {
    throw new AppError("Identity verification case upload limit exceeded", 400);
  }

  await ensurePrivateStorageRoot();
  const sha256 = crypto.createHash("sha256").update(upload.buffer).digest("hex");
  const duplicate = await prisma.identityVerificationEvidence.findFirst({
    where: { caseId, type: upload.type, sha256 },
    select: { id: true },
  });
  if (duplicate) throw new AppError("This evidence file has already been uploaded for the case", 409);

  const evidenceId = crypto.randomUUID();
  const storageKey = buildStorageKey(userId, caseId, evidenceId, upload.mimeType);

  await writeEvidenceFile(storageKey, upload.buffer);

  const evidence = await prisma.identityVerificationEvidence.create({
    data: {
      id: evidenceId,
      caseId,
      type: upload.type,
      storageKey,
      sha256,
      mimeType: upload.mimeType,
      sizeBytes: upload.buffer.length,
      scanStatus: "PENDING",
    },
    select: {
      id: true,
      type: true,
      sha256: true,
      mimeType: true,
      sizeBytes: true,
      scanStatus: true,
      uploadedAt: true,
    },
  });

  await prisma.identityVerificationAuditEvent.create({
    data: {
      caseId,
      userId,
      actorId: userId,
      eventType: "EVIDENCE_UPLOADED",
      metadata: {
        evidenceId: evidence.id,
        type: evidence.type,
        sha256: evidence.sha256,
        mimeType: evidence.mimeType,
        sizeBytes: evidence.sizeBytes,
        originalName: upload.originalName,
      },
      ipHash: upload.actorIpHash,
    },
  });

  return evidence;
}

export async function submitIdentityVerificationCase(userId: string, caseId: string, ipHash?: string) {
  const identityCase = await prisma.identityVerificationCase.findFirst({
    where: { id: caseId, userId },
    include: { evidence: true },
  });
  if (!identityCase) throw new AppError("Identity verification case not found", 404);
  if (identityCase.status !== "DRAFT" && identityCase.status !== "REJECTED") {
    throw new AppError("Identity verification case cannot be submitted", 400);
  }

  const uploadedTypes = new Set(identityCase.evidence.map((e) => e.type));
  for (const requiredType of ["ID_FRONT", "SELFIE_VIDEO_WITH_ID", "ADDRESS_PROOF"] as const) {
    if (!uploadedTypes.has(requiredType)) throw new AppError(`Missing required evidence: ${requiredType}`, 400);
  }

  const submittedAt = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const updatedCase = await tx.identityVerificationCase.update({
      where: { id: caseId },
      data: {
        status: "PENDING",
        submittedAt,
        decisionReason: null,
      },
      select: {
        id: true,
        status: true,
        submittedAt: true,
      },
    });

    await tx.user.update({
      where: { id: userId },
      data: {
        identityVerificationStatus: "PENDING",
        identityReviewRequiredAt: submittedAt,
        identityRejectedAt: null,
      },
    });

    await tx.identityVerificationAuditEvent.create({
      data: {
        caseId,
        userId,
        actorId: userId,
        eventType: "CASE_SUBMITTED",
        ipHash,
      },
    });

    return updatedCase;
  });

  recordIdentityInteractionLockOnChain(userId, "PENDING", "identity_case_submitted", {
    caseId,
    actorId: userId,
    effectiveAt: submittedAt.toISOString(),
  });

  return result;
}
type AdminDecisionInput = {
  decisionReason?: string;
  ageOver18?: boolean;
  verifiedRegion?: string;
  verifiedNationality?: string;
};

function resolveEvidenceStoragePath(storageKey: string) {
  const targetPath = path.resolve(STORAGE_ROOT, storageKey);
  if (!targetPath.startsWith(`${STORAGE_ROOT}${path.sep}`)) {
    throw new AppError("Invalid evidence storage path", 400);
  }
  return targetPath;
}

export async function listAdminIdentityVerificationCases(input: {
  status?: string;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, input.page || 1);
  const limit = Math.min(100, Math.max(1, input.limit || 20));
  const where = input.status ? { status: input.status } : {};

  const [cases, total] = await Promise.all([
    prisma.identityVerificationCase.findMany({
      where,
      orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        status: true,
        submittedAt: true,
        reviewedAt: true,
        decisionReason: true,
        riskFlags: true,
        expiresAt: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            id: true,
            email: true,
            username: true,
            displayName: true,
            location: true,
            region: true,
            nationality: true,
            dateOfBirth: true,
            identityVerificationStatus: true,
            ageVerified: true,
            ageOver18: true,
            regionVerified: true,
            verifiedRegion: true,
            verifiedNationality: true,
          },
        },
        reviewedBy: { select: { id: true, username: true, displayName: true } },
        _count: { select: { evidence: true, auditEvents: true } },
      },
    }),
    prisma.identityVerificationCase.count({ where }),
  ]);

  return {
    cases,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    },
  };
}

export async function getAdminIdentityVerificationCase(caseId: string, actorId: string, ipHash?: string) {
  const identityCase = await prisma.identityVerificationCase.findUnique({
    where: { id: caseId },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          username: true,
          displayName: true,
          location: true,
          region: true,
          nationality: true,
          dateOfBirth: true,
          identityVerificationStatus: true,
          identityVerifiedAt: true,
          identityRejectedAt: true,
          identityReviewRequiredAt: true,
          ageVerified: true,
          ageOver18: true,
          regionVerified: true,
          verifiedRegion: true,
          verifiedNationality: true,
        },
      },
      reviewedBy: { select: { id: true, username: true, displayName: true } },
      evidence: {
        orderBy: { uploadedAt: "asc" },
        select: {
          id: true,
          type: true,
          sha256: true,
          mimeType: true,
          sizeBytes: true,
          scanStatus: true,
          retentionDeleteAt: true,
          uploadedAt: true,
        },
      },
      auditEvents: {
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          eventType: true,
          metadata: true,
          createdAt: true,
          actor: { select: { id: true, username: true, displayName: true } },
        },
      },
    },
  });
  if (!identityCase) throw new AppError("Identity verification case not found", 404);

  await prisma.identityVerificationAuditEvent.create({
    data: {
      caseId,
      userId: identityCase.userId,
      actorId,
      eventType: "CASE_VIEWED",
      ipHash,
    },
  });

  return identityCase;
}

export async function getIdentityEvidenceForAdmin(
  caseId: string,
  evidenceId: string,
  actorId: string,
  ipHash?: string
) {
  const evidence = await prisma.identityVerificationEvidence.findFirst({
    where: { id: evidenceId, caseId },
    include: { case: { select: { userId: true } } },
  });
  if (!evidence) throw new AppError("Identity evidence not found", 404);

  const filePath = resolveEvidenceStoragePath(evidence.storageKey);
  const buffer = await fs.readFile(filePath).catch(() => {
    throw new AppError("Identity evidence file is missing from private storage", 404);
  });

  await prisma.identityVerificationAuditEvent.create({
    data: {
      caseId,
      userId: evidence.case.userId,
      actorId,
      eventType: "EVIDENCE_VIEWED",
      metadata: {
        evidenceId: evidence.id,
        type: evidence.type,
        sha256: evidence.sha256,
        mimeType: evidence.mimeType,
        sizeBytes: evidence.sizeBytes,
      },
      ipHash,
    },
  });

  return {
    buffer,
    mimeType: evidence.mimeType,
    fileName: `${evidence.type.toLowerCase()}-${evidence.id}${EXTENSION_BY_MIME[evidence.mimeType] || ".bin"}`,
    sizeBytes: evidence.sizeBytes,
  };
}

export async function approveIdentityVerificationCase(
  caseId: string,
  actorId: string,
  input: AdminDecisionInput,
  ipHash?: string
) {
  const reviewedAt = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const identityCase = await tx.identityVerificationCase.findUnique({
      where: { id: caseId },
      include: { user: { select: { id: true } } },
    });
    if (!identityCase) throw new AppError("Identity verification case not found", 404);
    if (identityCase.status !== "PENDING") throw new AppError("Only pending cases can be approved", 400);

    const updatedCase = await tx.identityVerificationCase.update({
      where: { id: caseId },
      data: {
        status: "APPROVED",
        reviewedAt,
        reviewedById: actorId,
        decisionReason: input.decisionReason?.trim() || "Approved",
      },
      select: { id: true, userId: true, status: true, reviewedAt: true, decisionReason: true },
    });

    const user = await tx.user.update({
      where: { id: identityCase.userId },
      data: {
        identityVerificationStatus: "APPROVED",
        identityVerifiedAt: reviewedAt,
        identityRejectedAt: null,
        identityReviewRequiredAt: null,
        ageVerified: input.ageOver18 !== undefined,
        ageOver18: Boolean(input.ageOver18),
        regionVerified: Boolean(input.verifiedRegion?.trim()),
        verifiedRegion: input.verifiedRegion?.trim() || null,
        verifiedNationality: input.verifiedNationality?.trim() || null,
      },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        identityVerificationStatus: true,
        identityVerifiedAt: true,
        ageVerified: true,
        ageOver18: true,
        regionVerified: true,
        verifiedRegion: true,
        verifiedNationality: true,
      },
    });

    await tx.identityVerificationAuditEvent.create({
      data: {
        caseId,
        userId: identityCase.userId,
        actorId,
        eventType: "CASE_APPROVED",
        metadata: {
          decisionReason: updatedCase.decisionReason,
          ageOver18: user.ageOver18,
          verifiedRegion: user.verifiedRegion,
          verifiedNationality: user.verifiedNationality,
          interactionState: "LOCKED_UNTIL_AUTHENTICATOR_SETUP",
        },
        ipHash,
      },
    });

    return { case: updatedCase, user, requiresAuthenticatorSetup: true };
  });

  blockchain.identityInteractionsLocked(result.user.id, "APPROVED", "identity_approved_authenticator_required", {
    caseId,
    actorId,
    effectiveAt: reviewedAt.toISOString(),
  });

  try {
    const emailId = await sendIdentityVerificationApprovedEmail(
      result.user.email,
      result.user.displayName ?? result.user.username
    );
    await prisma.identityVerificationAuditEvent.create({
      data: {
        caseId,
        userId: result.user.id,
        actorId,
        eventType: "APPROVAL_EMAIL_SENT",
        metadata: emailId ? { emailId } : undefined,
        ipHash,
      },
    });
  } catch (error) {
    console.error("Failed to send identity approval email:", error);
    await prisma.identityVerificationAuditEvent.create({
      data: {
        caseId,
        userId: result.user.id,
        actorId,
        eventType: "APPROVAL_EMAIL_FAILED",
        metadata: { reason: error instanceof Error ? error.message : "Unknown email error" },
        ipHash,
      },
    });
  }

  return result;
}

export async function rejectIdentityVerificationCase(
  caseId: string,
  actorId: string,
  reason: string,
  ipHash?: string
) {
  const decisionReason = reason?.trim();
  if (!decisionReason) throw new AppError("Rejection reason is required", 400);
  const reviewedAt = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const identityCase = await tx.identityVerificationCase.findUnique({ where: { id: caseId } });
    if (!identityCase) throw new AppError("Identity verification case not found", 404);
    if (identityCase.status !== "PENDING") throw new AppError("Only pending cases can be rejected", 400);

    const updatedCase = await tx.identityVerificationCase.update({
      where: { id: caseId },
      data: {
        status: "REJECTED",
        reviewedAt,
        reviewedById: actorId,
        decisionReason,
      },
      select: { id: true, userId: true, status: true, reviewedAt: true, decisionReason: true },
    });

    const user = await tx.user.update({
      where: { id: identityCase.userId },
      data: {
        identityVerificationStatus: "REJECTED",
        identityRejectedAt: reviewedAt,
        identityReviewRequiredAt: reviewedAt,
        identityVerifiedAt: null,
        ageVerified: false,
        ageOver18: false,
        regionVerified: false,
        verifiedRegion: null,
        verifiedNationality: null,
      },
      select: { id: true, email: true, username: true, displayName: true, identityVerificationStatus: true, identityRejectedAt: true },
    });

    await tx.identityVerificationAuditEvent.create({
      data: {
        caseId,
        userId: identityCase.userId,
        actorId,
        eventType: "CASE_REJECTED",
        metadata: { decisionReason },
        ipHash,
      },
    });

    return { case: updatedCase, user };
  });

  recordIdentityInteractionLockOnChain(result.user.id, "REJECTED", "identity_rejected", {
    caseId,
    actorId,
    effectiveAt: reviewedAt.toISOString(),
  });

  try {
    const emailId = await sendIdentityVerificationRejectedEmail(
      result.user.email,
      decisionReason,
      result.user.displayName ?? result.user.username
    );
    await prisma.identityVerificationAuditEvent.create({
      data: {
        caseId,
        userId: result.user.id,
        actorId,
        eventType: "REJECTION_EMAIL_SENT",
        metadata: emailId ? { emailId } : undefined,
        ipHash,
      },
    });
  } catch (error) {
    console.error("Failed to send identity rejection email:", error);
    await prisma.identityVerificationAuditEvent.create({
      data: {
        caseId,
        userId: result.user.id,
        actorId,
        eventType: "REJECTION_EMAIL_FAILED",
        metadata: { reason: error instanceof Error ? error.message : "Unknown email error" },
        ipHash,
      },
    });
  }

  return result;
}

export async function revokeIdentityVerificationCase(
  caseId: string,
  actorId: string,
  reason: string,
  ipHash?: string
) {
  const decisionReason = reason?.trim();
  if (!decisionReason) throw new AppError("Revocation reason is required", 400);
  const reviewedAt = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const identityCase = await tx.identityVerificationCase.findUnique({ where: { id: caseId } });
    if (!identityCase) throw new AppError("Identity verification case not found", 404);

    const updatedCase = await tx.identityVerificationCase.update({
      where: { id: caseId },
      data: {
        status: "REVOKED",
        reviewedAt,
        reviewedById: actorId,
        decisionReason,
      },
      select: { id: true, userId: true, status: true, reviewedAt: true, decisionReason: true },
    });

    const user = await tx.user.update({
      where: { id: identityCase.userId },
      data: {
        identityVerificationStatus: "REVOKED",
        identityRejectedAt: reviewedAt,
        identityReviewRequiredAt: reviewedAt,
        identityVerifiedAt: null,
        ageVerified: false,
        ageOver18: false,
        regionVerified: false,
        verifiedRegion: null,
        verifiedNationality: null,
      },
      select: { id: true, email: true, username: true, identityVerificationStatus: true },
    });

    await tx.identityVerificationAuditEvent.create({
      data: {
        caseId,
        userId: identityCase.userId,
        actorId,
        eventType: "CASE_REVOKED",
        metadata: { decisionReason },
        ipHash,
      },
    });

    return { case: updatedCase, user };
  });

  recordIdentityInteractionLockOnChain(result.user.id, "REVOKED", "identity_revoked", {
    caseId,
    actorId,
    effectiveAt: reviewedAt.toISOString(),
  });

  return result;
}
