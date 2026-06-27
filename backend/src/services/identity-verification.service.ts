import crypto from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

import jwt from "jsonwebtoken";

import config from "../config/index.js";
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
  "ADDRESS_VOICE_VIDEO",
] as const;

export type IdentityVerificationEvidenceType =
  (typeof IDENTITY_VERIFICATION_EVIDENCE_TYPES)[number];

const IDENTITY_CASE_ACTIVE_STATUSES = ["DRAFT", "PENDING", "REJECTED"];
const DEFAULT_STORAGE_ROOT = path.resolve(process.cwd(), "private", "identity-evidence");
const STORAGE_ROOT = path.resolve(
  process.env.IDENTITY_VERIFICATION_STORAGE_ROOT || DEFAULT_STORAGE_ROOT
);
const MAX_CASE_BYTES = 120 * 1024 * 1024;
const CAPTURE_SESSION_TTL_SECONDS = 30 * 60;
const REQUIRED_LIVE_CAPTURE_TYPES = [
  "ID_FRONT",
  "ID_BACK",
  "SELFIE_VIDEO_WITH_ID",
  "ADDRESS_PROOF",
  "ADDRESS_VOICE_VIDEO",
] as const satisfies readonly IdentityVerificationEvidenceType[];

const EVIDENCE_MIME_ALLOWLIST: Record<IdentityVerificationEvidenceType, string[]> = {
  ID_FRONT: ["image/jpeg", "image/png"],
  ID_BACK: ["image/jpeg", "image/png"],
  SELFIE_VIDEO_WITH_ID: ["video/mp4", "video/quicktime", "video/webm", "video/3gpp", "video/3gpp2", "video/x-matroska"],
  ADDRESS_PROOF: ["image/jpeg", "image/png"],
  ADDRESS_VOICE_VIDEO: ["video/mp4", "video/quicktime", "video/webm", "video/3gpp", "video/3gpp2", "video/x-matroska"],
};

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "application/pdf": ".pdf",
  "video/mp4": ".mp4",
  "video/quicktime": ".mov",
  "video/webm": ".webm",
  "video/3gpp": ".3gp",
  "video/3gpp2": ".3g2",
  "video/x-matroska": ".mkv",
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
  captureSessionToken?: string;
  clientCapturedAt?: string;
  captureStep?: string;
  userAgentHash?: string;
  clientTimezoneOffsetMinutes?: number;
};

type IdentityCaptureSessionToken = {
  purpose: "identity_capture";
  userId: string;
  caseId: string;
  captureSessionId: string;
  nonce: string;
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

function isValidCaptureTimestamp(value?: string) {
  if (!value) return false;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return false;
  const skewMs = Math.abs(Date.now() - timestamp);
  return skewMs <= CAPTURE_SESSION_TTL_SECONDS * 1000;
}

function verifyCaptureSessionToken(
  token: string | undefined,
  userId: string,
  caseId: string
): IdentityCaptureSessionToken {
  if (!token) {
    throw new AppError("Live camera capture session is required for identity evidence", 400);
  }

  try {
    const decoded = jwt.verify(token, config.jwt.secret) as Partial<IdentityCaptureSessionToken>;
    if (
      decoded.purpose !== "identity_capture" ||
      decoded.userId !== userId ||
      decoded.caseId !== caseId ||
      !decoded.captureSessionId ||
      !decoded.nonce
    ) {
      throw new AppError("Invalid identity capture session", 401);
    }

    return decoded as IdentityCaptureSessionToken;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("Identity capture session has expired or is invalid", 401);
  }
}

function normalizeMimeType(mimeType: string) {
  return mimeType.split(";")[0]?.trim().toLowerCase() || mimeType;
}

function hasIsoBaseMediaSignature(buffer: Buffer): boolean {
  return buffer.length > 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp";
}

function readMp4BoxSize(buffer: Buffer, offset: number) {
  if (offset + 8 > buffer.length) return null;
  const size32 = buffer.readUInt32BE(offset);
  if (size32 === 1) {
    if (offset + 16 > buffer.length) return null;
    const size64 = Number(buffer.readBigUInt64BE(offset + 8));
    return Number.isSafeInteger(size64) ? { size: size64, header: 16 } : null;
  }
  if (size32 === 0) return { size: buffer.length - offset, header: 8 };
  return { size: size32, header: 8 };
}

function mp4HasVideoTrack(buffer: Buffer): boolean {
  const containers = new Set(["moov", "trak", "mdia", "minf", "stbl", "edts", "dinf"]);
  const scan = (start: number, end: number): boolean => {
    let offset = start;
    while (offset + 8 <= end) {
      const box = readMp4BoxSize(buffer, offset);
      if (!box || box.size < box.header || offset + box.size > end) return false;
      const type = buffer.subarray(offset + 4, offset + 8).toString("ascii");
      if (type === "hdlr" && offset + box.header + 12 <= offset + box.size) {
        const handler = buffer.subarray(offset + box.header + 8, offset + box.header + 12).toString("ascii");
        if (handler === "vide") return true;
      }
      if (containers.has(type) && scan(offset + box.header, offset + box.size)) return true;
      offset += box.size;
    }
    return false;
  };
  return scan(0, buffer.length);
}

function readEbmlVint(buffer: Buffer, offset: number, maxLength: number, stripMarker: boolean) {
  if (offset >= buffer.length) return null;
  const first = buffer[offset];
  let marker = 0x80;
  let length = 1;
  while (length <= maxLength && (first & marker) === 0) {
    marker >>= 1;
    length += 1;
  }
  if (length > maxLength || offset + length > buffer.length) return null;
  let value = stripMarker ? first & (marker - 1) : first;
  for (let index = 1; index < length; index += 1) {
    value = value * 256 + buffer[offset + index];
  }
  return { value, length };
}

function readEbmlUnsigned(buffer: Buffer, start: number, end: number) {
  let value = 0;
  for (let offset = start; offset < end; offset += 1) value = value * 256 + buffer[offset];
  return value;
}

function webmHasVideoTrack(buffer: Buffer): boolean {
  const masterElementIds = new Set([0x1a45dfa3, 0x18538067, 0x1654ae6b, 0xae, 0xe0, 0x1f43b675, 0xa0]);
  const readElement = (offset: number, end: number) => {
    const id = readEbmlVint(buffer, offset, 4, false);
    if (!id) return null;
    const size = readEbmlVint(buffer, offset + id.length, 8, true);
    if (!size) return null;
    const dataStart = offset + id.length + size.length;
    const declaredEnd = dataStart + size.value;
    return {
      id: id.value,
      dataStart,
      dataEnd: Math.min(declaredEnd, end, buffer.length),
      nextOffset: Math.min(declaredEnd, end, buffer.length),
    };
  };

  const trackEntryHasVideo = (start: number, end: number): boolean => {
    let offset = start;
    while (offset < end) {
      const element = readElement(offset, end);
      if (!element || element.nextOffset <= offset) return false;
      if (element.id === 0x83 && readEbmlUnsigned(buffer, element.dataStart, element.dataEnd) === 1) {
        return true;
      }
      offset = element.nextOffset;
    }
    return false;
  };

  const scan = (start: number, end: number): boolean => {
    let offset = start;
    while (offset < end) {
      const element = readElement(offset, end);
      if (!element || element.nextOffset <= offset) return false;
      if (element.id === 0xae && trackEntryHasVideo(element.dataStart, element.dataEnd)) return true;
      if (masterElementIds.has(element.id) && scan(element.dataStart, element.dataEnd)) return true;
      offset = element.nextOffset;
    }
    return false;
  };

  return hasEbmlSignature(buffer) && scan(0, buffer.length);
}
function hasEbmlSignature(buffer: Buffer): boolean {
  return buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
}

function isVideoEvidenceType(type: IdentityVerificationEvidenceType) {
  return type === "SELFIE_VIDEO_WITH_ID" || type === "ADDRESS_VOICE_VIDEO";
}

function resolveEvidenceMimeType(
  type: IdentityVerificationEvidenceType,
  buffer: Buffer,
  declaredMimeType: string
) {
  const mimeType = normalizeMimeType(declaredMimeType);

  if (isVideoEvidenceType(type)) {
    if (hasIsoBaseMediaSignature(buffer)) {
      if (mimeType === "video/quicktime" || mimeType === "video/3gpp" || mimeType === "video/3gpp2") {
        return mimeType;
      }
      return "video/mp4";
    }
    if (hasEbmlSignature(buffer)) {
      return mimeType === "video/x-matroska" ? "video/x-matroska" : "video/webm";
    }
  }

  return mimeType;
}

function hasValidSignature(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === "image/jpeg") return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimeType === "application/pdf") return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  if (["video/mp4", "video/quicktime", "video/3gpp", "video/3gpp2"].includes(mimeType)) return hasIsoBaseMediaSignature(buffer) && mp4HasVideoTrack(buffer);
  if (mimeType === "video/webm" || mimeType === "video/x-matroska") return hasEbmlSignature(buffer) && webmHasVideoTrack(buffer);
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

export async function startIdentityCaptureSession(
  userId: string,
  caseId: string,
  input: { ipHash?: string; userAgentHash?: string } = {}
) {
  const identityCase = await prisma.identityVerificationCase.findFirst({
    where: { id: caseId, userId },
    select: { id: true, status: true },
  });
  if (!identityCase) throw new AppError("Identity verification case not found", 404);
  if (identityCase.status !== "DRAFT" && identityCase.status !== "PENDING" && identityCase.status !== "REJECTED") {
    throw new AppError("Live capture can only be started for an active identity case", 400);
  }

  const captureSessionId = crypto.randomUUID();
  const nonce = crypto.randomBytes(24).toString("base64url");
  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + CAPTURE_SESSION_TTL_SECONDS * 1000);
  const token = jwt.sign(
    {
      purpose: "identity_capture",
      userId,
      caseId,
      captureSessionId,
      nonce,
    } satisfies IdentityCaptureSessionToken,
    config.jwt.secret,
    { expiresIn: CAPTURE_SESSION_TTL_SECONDS }
  );

  await prisma.identityVerificationAuditEvent.create({
    data: {
      caseId,
      userId,
      actorId: userId,
      eventType: "CAPTURE_SESSION_STARTED",
      metadata: {
        captureSessionId,
        nonceHash: hashAuditValue(nonce),
        startedAt: startedAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        requiredTypes: REQUIRED_LIVE_CAPTURE_TYPES,
        userAgentHash: input.userAgentHash,
      },
      ipHash: input.ipHash,
    },
  });

  return {
    captureSessionId,
    challengeNonce: nonce,
    token,
    serverStartedAt: startedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    requiredTypes: REQUIRED_LIVE_CAPTURE_TYPES,
  };
}

export async function uploadIdentityEvidence(
  userId: string,
  caseId: string,
  upload: IdentityEvidenceUpload
) {
  assertEvidenceType(upload.type);
  const captureSession = verifyCaptureSessionToken(upload.captureSessionToken, userId, caseId);
  if (!isValidCaptureTimestamp(upload.clientCapturedAt)) {
    throw new AppError("A current live capture timestamp is required", 400);
  }

  const mimeType = resolveEvidenceMimeType(upload.type, upload.buffer, upload.mimeType);
  const allowedMimes = EVIDENCE_MIME_ALLOWLIST[upload.type];
  if (!allowedMimes.includes(mimeType)) {
    throw new AppError("File type is not allowed for this evidence", 400);
  }
  if (!hasValidSignature(upload.buffer, mimeType)) {
    throw new AppError("Uploaded file content does not match the declared file type", 400);
  }

  const identityCase = await prisma.identityVerificationCase.findFirst({
    where: { id: caseId, userId },
    select: { id: true, status: true },
  });
  if (!identityCase) throw new AppError("Identity verification case not found", 404);
  if (identityCase.status !== "DRAFT" && identityCase.status !== "PENDING" && identityCase.status !== "REJECTED") {
    throw new AppError("Evidence can only be uploaded for an active identity case", 400);
  }

  const [existingSize, previousEvidence] = await Promise.all([
    prisma.identityVerificationEvidence.aggregate({
      where: { caseId },
      _sum: { sizeBytes: true },
    }),
    prisma.identityVerificationEvidence.findMany({
      where: { caseId, type: upload.type },
      select: { id: true, storageKey: true, sizeBytes: true, sha256: true },
    }),
  ]);
  const replacingBytes = previousEvidence.reduce((total, item) => total + item.sizeBytes, 0);
  if ((existingSize._sum.sizeBytes ?? 0) - replacingBytes + upload.buffer.length > MAX_CASE_BYTES) {
    throw new AppError("Identity verification case upload limit exceeded", 400);
  }

  await ensurePrivateStorageRoot();
  const sha256 = crypto.createHash("sha256").update(upload.buffer).digest("hex");
  const exactReplacement = previousEvidence.find((item) => item.sha256 === sha256);
  if (exactReplacement) {
    const staleEvidence = previousEvidence.filter((item) => item.id !== exactReplacement.id);
    const evidence = await prisma.$transaction(async (tx) => {
      const current = await tx.identityVerificationEvidence.findUnique({
        where: { id: exactReplacement.id },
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
      if (staleEvidence.length) {
        await tx.identityVerificationEvidence.deleteMany({
          where: { id: { in: staleEvidence.map((item) => item.id) } },
        });
      }
      return current;
    });
    await Promise.all(
      staleEvidence.map((item) =>
        fs.unlink(resolveEvidenceStoragePath(item.storageKey)).catch(() => undefined)
      )
    );
    if (evidence) return evidence;
  }

  const evidenceId = crypto.randomUUID();
  const storageKey = buildStorageKey(userId, caseId, evidenceId, mimeType);

  await writeEvidenceFile(storageKey, upload.buffer);

  const evidence = await prisma.$transaction(async (tx) => {
    const created = await tx.identityVerificationEvidence.create({
      data: {
        id: evidenceId,
        caseId,
        type: upload.type,
        storageKey,
        sha256,
        mimeType,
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

    if (previousEvidence.length) {
      await tx.identityVerificationEvidence.deleteMany({
        where: { id: { in: previousEvidence.map((item) => item.id) } },
      });
    }

    return created;
  });

  await Promise.all(
    previousEvidence.map((item) =>
      fs.unlink(resolveEvidenceStoragePath(item.storageKey)).catch(() => undefined)
    )
  );

  await prisma.identityVerificationAuditEvent.create({
    data: {
      caseId,
      userId,
      actorId: userId,
      eventType: "EVIDENCE_CAPTURED",
      metadata: {
        evidenceId: evidence.id,
        type: evidence.type,
        sha256: evidence.sha256,
        mimeType: evidence.mimeType,
        sizeBytes: evidence.sizeBytes,
        captureSessionId: captureSession.captureSessionId,
        nonceHash: hashAuditValue(captureSession.nonce),
        captureStep: upload.captureStep,
        clientCapturedAt: upload.clientCapturedAt,
        serverReceivedAt: new Date().toISOString(),
        clientTimezoneOffsetMinutes: upload.clientTimezoneOffsetMinutes,
        userAgentHash: upload.userAgentHash,
        source: "live_camera",
        replacedEvidenceIds: previousEvidence.map((item) => item.id),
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
  for (const requiredType of REQUIRED_LIVE_CAPTURE_TYPES) {
    if (!uploadedTypes.has(requiredType)) throw new AppError(`Missing required evidence: ${requiredType}`, 400);
  }
  const liveCaptureEvents = await prisma.identityVerificationAuditEvent.findMany({
    where: {
      caseId,
      userId,
      eventType: "EVIDENCE_CAPTURED",
    },
    select: { metadata: true },
  });
  const liveEvidenceIds = new Set(
    liveCaptureEvents
      .map((event) => {
        const metadata = event.metadata as { evidenceId?: unknown } | null;
        return typeof metadata?.evidenceId === "string" ? metadata.evidenceId : null;
      })
      .filter(Boolean)
  );
  for (const requiredType of REQUIRED_LIVE_CAPTURE_TYPES) {
    const hasLiveEvidence = identityCase.evidence.some(
      (e) => e.type === requiredType && liveEvidenceIds.has(e.id)
    );
    if (!hasLiveEvidence) {
      throw new AppError(`Live camera capture is required for: ${requiredType}`, 400);
    }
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
const VOUCH_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7;

type IdentityVouchTokenRecord = {
  id: string;
  targetEmail: string;
  status: string;
  expiresAt: Date;
  redeemedAt: Date | null;
  revokedAt: Date | null;
  revokedReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  caseId?: string | null;
  voucher?: {
    id: string;
    username: string;
    displayName: string | null;
    email?: string;
    verifiedRegion?: string | null;
    verifiedNationality?: string | null;
  } | null;
};

function normalizeVouchEmail(email: string) {
  return email.trim().toLowerCase();
}

function hashVouchToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function generateVouchToken() {
  return crypto.randomBytes(24).toString("base64url");
}

function serializeVouchToken(record: IdentityVouchTokenRecord, rawToken?: string) {
  return {
    id: record.id,
    targetEmail: record.targetEmail,
    status: record.status,
    expiresAt: record.expiresAt,
    redeemedAt: record.redeemedAt,
    revokedAt: record.revokedAt,
    revokedReason: record.revokedReason,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    caseId: record.caseId ?? null,
    voucher: record.voucher
      ? {
          id: record.voucher.id,
          username: record.voucher.username,
          displayName: record.voucher.displayName,
          email: record.voucher.email,
          verifiedRegion: record.voucher.verifiedRegion,
          verifiedNationality: record.voucher.verifiedNationality,
        }
      : null,
    ...(rawToken ? { token: rawToken } : {}),
  };
}

async function assertCanCreateVouch(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      role: true,
      emailVerified: true,
      identityVerificationStatus: true,
      identityVerifiedAt: true,
    },
  });
  if (!user) throw new AppError("User not found", 404);
  if (user.role === "SUPERUSER") return user;
  if (!canUseVoiceActions(user)) {
    throw new AppError("Only approved verified users can vouch for someone.", 403, "VOUCHER_NOT_VERIFIED");
  }
  return user;
}

export async function createIdentityVouchToken(voucherId: string, targetEmailInput: string) {
  const voucher = await assertCanCreateVouch(voucherId);
  const targetEmail = normalizeVouchEmail(targetEmailInput);
  if (!targetEmail || !targetEmail.includes("@")) throw new AppError("A valid friend email is required", 400);
  if (targetEmail === voucher.email.toLowerCase()) throw new AppError("You cannot vouch for your own email", 400);

  const rawToken = generateVouchToken();
  const tokenHash = hashVouchToken(rawToken);
  const expiresAt = new Date(Date.now() + VOUCH_TOKEN_TTL_MS);
  const record = await prisma.identityVouchToken.create({
    data: {
      voucherId,
      targetEmail,
      tokenHash,
      expiresAt,
    },
    include: {
      voucher: {
        select: {
          id: true,
          username: true,
          displayName: true,
          email: true,
          verifiedRegion: true,
          verifiedNationality: true,
        },
      },
    },
  });

  await prisma.identityVerificationAuditEvent.create({
    data: {
      userId: voucherId,
      actorId: voucherId,
      eventType: "VOUCH_TOKEN_CREATED",
      metadata: { targetEmail, vouchTokenId: record.id, expiresAt: expiresAt.toISOString() },
    },
  });

  return serializeVouchToken(record, rawToken);
}

export async function listIdentityVouchTokens(voucherId: string) {
  await assertCanCreateVouch(voucherId);
  const records = await prisma.identityVouchToken.findMany({
    where: { voucherId },
    orderBy: { createdAt: "desc" },
    take: 25,
    include: {
      voucher: {
        select: {
          id: true,
          username: true,
          displayName: true,
          email: true,
          verifiedRegion: true,
          verifiedNationality: true,
        },
      },
    },
  });
  return records.map((record) => serializeVouchToken(record));
}

export async function revokeIdentityVouchToken(voucherId: string, tokenId: string, reason = "Revoked by voucher") {
  await assertCanCreateVouch(voucherId);
  const existing = await prisma.identityVouchToken.findFirst({ where: { id: tokenId, voucherId } });
  if (!existing) throw new AppError("Vouch token not found", 404);
  if (existing.redeemedAt) throw new AppError("Redeemed vouch tokens cannot be revoked", 400);
  const record = await prisma.identityVouchToken.update({
    where: { id: tokenId },
    data: { status: "REVOKED", revokedAt: new Date(), revokedReason: reason },
    include: {
      voucher: {
        select: {
          id: true,
          username: true,
          displayName: true,
          email: true,
          verifiedRegion: true,
          verifiedNationality: true,
        },
      },
    },
  });
  return serializeVouchToken(record);
}

export async function redeemIdentityVouchToken(userId: string, rawToken: string) {
  const token = rawToken.trim();
  if (!token) throw new AppError("Vouch token is required", 400);
  const tokenHash = hashVouchToken(token);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true },
  });
  if (!user) throw new AppError("User not found", 404);

  const record = await prisma.identityVouchToken.findUnique({
    where: { tokenHash },
    include: {
      voucher: {
        select: {
          id: true,
          username: true,
          displayName: true,
          email: true,
          verifiedRegion: true,
          verifiedNationality: true,
        },
      },
    },
  });
  if (!record) throw new AppError("Vouch token not found", 404);
  if (record.targetEmail !== user.email.toLowerCase()) throw new AppError("This vouch token is for a different email", 403);
  if (record.revokedAt || record.status === "REVOKED") throw new AppError("This vouch token has been revoked", 400);
  if (record.redeemedAt || record.status === "REDEEMED") throw new AppError("This vouch token has already been used", 400);
  if (record.expiresAt.getTime() <= Date.now()) throw new AppError("This vouch token has expired", 400);

  const identityCase = await prisma.identityVerificationCase.findFirst({
    where: { userId, status: { in: IDENTITY_CASE_ACTIVE_STATUSES } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });

  const updated = await prisma.identityVouchToken.update({
    where: { id: record.id },
    data: {
      status: "REDEEMED",
      redeemedAt: new Date(),
      caseId: identityCase?.id,
    },
    include: {
      voucher: {
        select: {
          id: true,
          username: true,
          displayName: true,
          email: true,
          verifiedRegion: true,
          verifiedNationality: true,
        },
      },
    },
  });

  await prisma.identityVerificationAuditEvent.create({
    data: {
      caseId: identityCase?.id,
      userId,
      actorId: userId,
      eventType: "VOUCH_TOKEN_REDEEMED",
      metadata: { vouchTokenId: record.id, voucherId: record.voucherId, targetEmail: record.targetEmail },
    },
  });

  return serializeVouchToken(updated);
}

async function listVouchesForCaseUser(email: string, caseId: string) {
  const targetEmail = normalizeVouchEmail(email);
  const records = await prisma.identityVouchToken.findMany({
    where: {
      OR: [{ targetEmail }, { caseId }],
    },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: {
      voucher: {
        select: {
          id: true,
          username: true,
          displayName: true,
          email: true,
          verifiedRegion: true,
          verifiedNationality: true,
        },
      },
    },
  });
  return records.map((record) => serializeVouchToken(record));
}
type AdminDecisionInput = {
  decisionReason?: string;
  reason?: string;
  ageOver18?: boolean;
  ageRequirementMet?: boolean;
  ageStatus?: string;
  parentVerified?: boolean;
  verifiedRegion?: string;
  verifiedNationality?: string;
  reviewChecks?: Record<string, boolean>;
  issueFlags?: string[];
  otherIssue?: string;
};

function cleanStringList(value?: string[]) {
  return Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : [];
}

function buildReviewMetadata(input: AdminDecisionInput) {
  const issueFlags = cleanStringList(input.issueFlags);
  return {
    reviewChecks: input.reviewChecks || {},
    issueFlags,
    otherIssue: input.otherIssue?.trim() || undefined,
    ageStatus: input.ageStatus?.trim() || undefined,
    parentVerified: Boolean(input.parentVerified),
    ageRequirementMet: Boolean(input.ageRequirementMet ?? input.ageOver18),
  };
}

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

  const vouchTokens = await listVouchesForCaseUser(identityCase.user.email, identityCase.id);
  return { ...identityCase, vouchTokens };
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
        ageVerified: input.ageRequirementMet !== undefined || input.ageOver18 !== undefined,
        ageOver18: Boolean(input.ageRequirementMet ?? input.ageOver18),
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
          ...buildReviewMetadata(input),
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
  ipHash?: string,
  input: AdminDecisionInput = {}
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
        riskFlags: cleanStringList(input.issueFlags),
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
        metadata: { decisionReason, ...buildReviewMetadata(input) },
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
