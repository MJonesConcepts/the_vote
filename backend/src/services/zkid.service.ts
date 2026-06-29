import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { GoogleAuth, type GoogleAuthOptions } from "google-auth-library";
import prisma from "../config/database.js";
import config from "../config/index.js";
import { AppError } from "../utils/helpers.js";
import { isGroth16VerifierConfigured, verifyGroth16Proof } from "./zkid-proof.service.js";
import { blockchain } from "./blockchain.service.js";

type Platform = "android" | "ios";

type EnrollmentChallengeInput = {
  deviceAttestation: string;
  platform: Platform;
};

type EnrollmentSubmitInput = {
  setupToken?: string;
  nullifier: string;
  commitment: string;
  proof: unknown;
  publicSignals: string[];
  nationality: string;
  region: string;
  helperData: string;
  challengeId: string;
};

type SessionVerifyInput = {
  nullifier: string;
  proof: unknown;
  publicSignals: string[];
  challengeId: string;
  timestamp: number;
};

type DeviceCheckInput = {
  checkedAt?: string;
  platform?: Platform;
  supported: boolean;
  isPhysicalDevice?: boolean;
  hasCamera?: boolean;
  hasBiometricHardware?: boolean;
  hasBiometricEnrollment?: boolean;
  attestationAvailable?: boolean;
  attestationNonce?: string;
  attestationToken?: string;
  reason?: string;
  source?: string;
};

type DeviceCheckRequestMeta = {
  userAgent?: string;
  forwardedFor?: string;
};

const ZKID_TOKEN_PREFIX = "zkid_";
const PLAY_INTEGRITY_SCOPE = "https://www.googleapis.com/auth/playintegrity";

type PlayIntegrityTokenPayload = {
  requestDetails?: {
    requestPackageName?: string;
    nonce?: string;
    timestampMillis?: string;
  };
  appIntegrity?: {
    appRecognitionVerdict?: string;
    packageName?: string;
    certificateSha256Digest?: string[];
    versionCode?: string;
  };
  deviceIntegrity?: {
    deviceRecognitionVerdict?: string[];
  };
  accountDetails?: {
    appLicensingVerdict?: string;
  };
};

type ZkidSetupTokenPayload = {
  userId: string;
  purpose: "zkid_setup";
};

type PlayIntegrityVerification = {
  available: boolean;
  verified: boolean;
  reason: string;
  requestPackageName?: string;
  appRecognitionVerdict?: string;
  deviceRecognitionVerdict: string[];
  certificateSha256Digest?: string[];
  versionCode?: string;
};

function addSeconds(date: Date, seconds: number) {
  return new Date(date.getTime() + seconds * 1000);
}

function hashValue(value: unknown) {
  return crypto
    .createHash("sha256")
    .update(typeof value === "string" ? value : JSON.stringify(value))
    .digest("hex");
}

function normalizeBase64Url(value?: string) {
  return (value ?? "")
    .trim()
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function verifyZkidSetupToken(token?: string) {
  if (!token) throw new AppError("ZKID setup token is required", 401);
  try {
    const decoded = jwt.verify(token, config.jwt.secret) as Partial<ZkidSetupTokenPayload>;
    if (decoded.purpose !== "zkid_setup" || !decoded.userId) throw new Error("Invalid setup token");
    return decoded.userId;
  } catch {
    throw new AppError("Invalid or expired ZKID setup token", 401);
  }
}

function newChallengeId(prefix: string) {
  return `${prefix}_${crypto.randomUUID()}`;
}

function newSessionToken() {
  return `${ZKID_TOKEN_PREFIX}${crypto.randomBytes(32).toString("base64url")}`;
}

type ProofVerificationResult = {
  accepted: boolean;
  status: "ACCEPTED_PLACEHOLDER" | "ACCEPTED_GROTH16" | "REJECTED";
  mode: "placeholder" | "required" | "groth16";
  verificationKeyId?: string;
  reason: string;
};

async function verifyProofBoundary(kind: "enrollment" | "session", proof: unknown, publicSignals: string[]): Promise<ProofVerificationResult> {
  const proofRecord = typeof proof === "object" && proof !== null ? (proof as Record<string, unknown>) : null;
  if (!proofRecord || !Array.isArray(publicSignals) || publicSignals.length === 0) {
    return {
      accepted: false,
      status: "REJECTED",
      mode: getProofVerificationMode(),
      reason: "Proof payload missing",
    };
  }

  if (proofRecord.placeholder === true) {
    if (!config.zkid.allowPlaceholderProofs) {
      return {
        accepted: false,
        status: "REJECTED",
        mode: "required",
        reason: "Placeholder ZKID proofs are disabled",
      };
    }

    return {
      accepted: true,
      status: "ACCEPTED_PLACEHOLDER",
      mode: "placeholder",
      reason: "Accepted by explicit placeholder verifier gate",
    };
  }

  const groth16Result = await verifyGroth16Proof(kind, proof, publicSignals);
  if (groth16Result.configured) {
    return {
      accepted: groth16Result.accepted,
      status: groth16Result.accepted ? "ACCEPTED_GROTH16" : "REJECTED",
      mode: "groth16",
      verificationKeyId: groth16Result.verificationKeyId,
      reason: groth16Result.reason,
    };
  }

  return {
    accepted: false,
    status: "REJECTED",
    mode: "required",
    reason: "Real ZKID proof verifier is not configured",
  };
}

function getProofVerificationMode() {
  if (isGroth16VerifierConfigured()) return "groth16";
  return config.zkid.allowPlaceholderProofs ? "placeholder" : "required";
}

function getPlayIntegrityAuthOptions(): GoogleAuthOptions | null {
  const credentialsJson = config.zkid.playIntegrity.credentialsJson.trim();
  if (credentialsJson) {
    try {
      return {
        credentials: JSON.parse(credentialsJson),
        scopes: [PLAY_INTEGRITY_SCOPE],
      };
    } catch {
      return null;
    }
  }

  const keyFile = config.zkid.playIntegrity.credentialsFile.trim();
  if (keyFile) {
    return {
      keyFile,
      scopes: [PLAY_INTEGRITY_SCOPE],
    };
  }

  return null;
}

export class ZkidService {
  getStatus() {
    return {
      enabled: config.zkid.enabled,
      enrollmentRequired: config.zkid.enrollmentRequired,
      allowPasswordFallback: config.zkid.allowPasswordFallback,
      sessionTtlSeconds: config.zkid.sessionTtlSeconds,
      mobileEnrollmentRequired: true,
      supportedPlatforms: ["android", "ios"],
      androidPlayIntegrityConfigured: Boolean(getPlayIntegrityAuthOptions()),
      proofVerification: getProofVerificationMode(),
    };
  }

  async recordDeviceCheck(input: DeviceCheckInput, meta: DeviceCheckRequestMeta = {}) {
    const recordedAt = new Date();
    const attestation = await this.verifyPlayIntegrityAttestation(input);
    const attestationAvailable = Boolean(input.attestationAvailable) && attestation.available;
    const supported = Boolean(input.supported) && attestation.verified;
    const reason = supported ? input.reason ?? "Ready" : attestation.reason || input.reason || "";
    const payload = {
      checkedAt: input.checkedAt ?? recordedAt.toISOString(),
      platform: input.platform ?? "unknown",
      supported,
      isPhysicalDevice: Boolean(input.isPhysicalDevice),
      hasCamera: Boolean(input.hasCamera),
      hasBiometricHardware: Boolean(input.hasBiometricHardware),
      hasBiometricEnrollment: Boolean(input.hasBiometricEnrollment),
      attestationAvailable,
      attestationVerified: attestation.verified,
      attestationReason: attestation.reason,
      appRecognitionVerdict: attestation.appRecognitionVerdict ?? "",
      certificateSha256Digest: attestation.certificateSha256Digest ?? [],
      appVersionCode: attestation.versionCode ?? "",
      deviceRecognitionVerdict: attestation.deviceRecognitionVerdict,
      reason,
      source: input.source ?? "unknown",
      userAgent: meta.userAgent ?? "",
      forwardedFor: meta.forwardedFor ? hashValue(meta.forwardedFor) : "",
      recordedAt: recordedAt.toISOString(),
    };

    console.info("[zkid] Device readiness check", payload);

    return {
      recorded: true,
      recordedAt,
      supported,
      attestationAvailable,
      reason,
      attestation: {
        verified: attestation.verified,
        reason: attestation.reason,
        appRecognitionVerdict: attestation.appRecognitionVerdict,
        certificateSha256Digest: attestation.certificateSha256Digest,
        appVersionCode: attestation.versionCode,
        deviceRecognitionVerdict: attestation.deviceRecognitionVerdict,
      },
    };
  }

  private async verifyPlayIntegrityAttestation(input: DeviceCheckInput): Promise<PlayIntegrityVerification> {
    if (input.platform !== "android") {
      return {
        available: Boolean(input.attestationAvailable),
        verified: input.platform === "ios" ? Boolean(input.attestationAvailable) : false,
        reason: input.reason ?? "Play Integrity verification only applies to Android.",
        deviceRecognitionVerdict: [],
      };
    }

    if (!input.attestationToken || !input.attestationNonce) {
      return {
        available: false,
        verified: false,
        reason: input.reason || "Android Play Integrity attestation token is missing.",
        deviceRecognitionVerdict: [],
      };
    }

    const authOptions = getPlayIntegrityAuthOptions();
    if (!authOptions) {
      return {
        available: false,
        verified: false,
        reason: "Android Play Integrity backend credentials are not configured.",
        deviceRecognitionVerdict: [],
      };
    }

    try {
      const auth = new GoogleAuth(authOptions);
      const client = await auth.getClient();
      const packageName = config.zkid.playIntegrity.packageName;
      const response = await client.request<{ tokenPayloadExternal?: PlayIntegrityTokenPayload }>({
        url: `https://playintegrity.googleapis.com/v1/${packageName}:decodeIntegrityToken`,
        method: "POST",
        data: { integrity_token: input.attestationToken },
      });
      const payload = response.data.tokenPayloadExternal;
      const requestDetails = payload?.requestDetails;
      const appIntegrity = payload?.appIntegrity;
      const deviceRecognitionVerdict = payload?.deviceIntegrity?.deviceRecognitionVerdict ?? [];
      const requestPackageName = requestDetails?.requestPackageName ?? appIntegrity?.packageName;
      const appRecognitionVerdict = appIntegrity?.appRecognitionVerdict;
      const certificateSha256Digest = appIntegrity?.certificateSha256Digest ?? [];
      const versionCode = appIntegrity?.versionCode;
      const requiredDeviceVerdict = config.zkid.playIntegrity.requiredDeviceVerdict;
      const allowedAppVerdicts = config.zkid.playIntegrity.allowedAppVerdicts;
      const allowedCertificateDigests = config.zkid.playIntegrity.allowedCertificateDigests;
      const returnedNonce = requestDetails?.nonce;

      if (!returnedNonce) {
        return {
          available: true,
          verified: false,
          reason: "Android Play Integrity nonce is missing from the verdict.",
          requestPackageName,
          appRecognitionVerdict,
          deviceRecognitionVerdict,
          certificateSha256Digest,
          versionCode,
        };
      }

      if (normalizeBase64Url(returnedNonce) !== normalizeBase64Url(input.attestationNonce)) {
        return {
          available: true,
          verified: false,
          reason: "Android Play Integrity nonce mismatch.",
          requestPackageName,
          appRecognitionVerdict,
          deviceRecognitionVerdict,
          certificateSha256Digest,
          versionCode,
        };
      }

      if (requestPackageName !== packageName) {
        return {
          available: true,
          verified: false,
          reason: "Android Play Integrity package mismatch.",
          requestPackageName,
          appRecognitionVerdict,
          deviceRecognitionVerdict,
          certificateSha256Digest,
          versionCode,
        };
      }

      if (!appRecognitionVerdict || !allowedAppVerdicts.includes(appRecognitionVerdict)) {
        return {
          available: true,
          verified: false,
          reason: `Android Play Integrity app verdict is ${appRecognitionVerdict ?? "missing"}.`,
          requestPackageName,
          appRecognitionVerdict,
          deviceRecognitionVerdict,
          certificateSha256Digest,
          versionCode,
        };
      }

      if (
        allowedCertificateDigests.length > 0 &&
        !certificateSha256Digest.some((digest) => allowedCertificateDigests.includes(digest))
      ) {
        return {
          available: true,
          verified: false,
          reason: "Android Play Integrity app certificate digest is not allowed.",
          requestPackageName,
          appRecognitionVerdict,
          deviceRecognitionVerdict,
          certificateSha256Digest,
          versionCode,
        };
      }

      if (!deviceRecognitionVerdict.includes(requiredDeviceVerdict)) {
        return {
          available: true,
          verified: false,
          reason: `Android Play Integrity device verdict does not include ${requiredDeviceVerdict}.`,
          requestPackageName,
          appRecognitionVerdict,
          deviceRecognitionVerdict,
          certificateSha256Digest,
          versionCode,
        };
      }

      return {
        available: true,
        verified: true,
        reason: "Android Play Integrity attestation verified.",
        requestPackageName,
        appRecognitionVerdict,
        deviceRecognitionVerdict,
        certificateSha256Digest,
        versionCode,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown Play Integrity verification error";
      return {
        available: false,
        verified: false,
        reason: `Android Play Integrity verification failed: ${message}`,
        deviceRecognitionVerdict: [],
      };
    }
  }

  async createEnrollmentChallenge(input: EnrollmentChallengeInput) {
    const challengeId = newChallengeId("enroll");
    const now = new Date();
    const expiresAt = addSeconds(now, config.zkid.sessionTtlSeconds);

    await prisma.zkidProofAuditEvent.create({
      data: {
        eventType: "ENROLLMENT_CHALLENGE_ISSUED",
        status: "ISSUED",
        challengeId,
        reason: `platform=${input.platform}; attestationHash=${hashValue(input.deviceAttestation)}`,
      },
    });

    return {
      challengeId,
      expiresAt,
      serverNonce: crypto.randomBytes(32).toString("hex"),
      proofVerification: getProofVerificationMode(),
    };
  }

  async submitEnrollment(input: EnrollmentSubmitInput) {
    const userId = verifyZkidSetupToken(input.setupToken);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, emailVerified: true },
    });
    if (!user || !user.emailVerified) {
      await this.auditEnrollmentFailure(input, "Email verification required");
      throw new AppError("Email verification is required before ZKID setup", 403);
    }

    const proofVerification = await verifyProofBoundary("enrollment", input.proof, input.publicSignals);
    if (!proofVerification.accepted) {
      await this.auditEnrollmentFailure(input, proofVerification.reason);
      throw new AppError("Invalid ZKID proof", 400);
    }

    const existing = await prisma.zkidIdentity.findFirst({
      where: {
        OR: [
          { nullifier: input.nullifier },
          { userId, status: "ACTIVE", revokedAt: null },
        ],
      },
      select: { id: true },
    });
    if (existing) {
      await this.auditEnrollmentFailure(input, "Duplicate or already enrolled identity");
      throw new AppError("ZKID identity already enrolled", 409);
    }

    const identity = await prisma.zkidIdentity.create({
      data: {
        userId,
        nullifier: input.nullifier,
        commitment: input.commitment,
        helperData: input.helperData,
        nationality: input.nationality.toUpperCase(),
        region: input.region.trim(),
        identityLayer: 1,
        verificationKeyId: proofVerification.verificationKeyId,
        status: "ACTIVE",
        auditEvents: {
          create: {
            userId,
            eventType: "ENROLLMENT_PROOF_VERIFIED",
            status: proofVerification.status,
            verificationKeyId: proofVerification.verificationKeyId,
            challengeId: input.challengeId,
            proofHash: hashValue(input.proof),
            publicSignalsHash: hashValue(input.publicSignals),
            reason: proofVerification.reason,
          },
        },
      },
    });

    return {
      identityId: identity.id,
      nullifier: identity.nullifier,
      identityLayer: identity.identityLayer,
      status: identity.status,
      proofVerification: proofVerification.mode,
    };
  }

  async createSessionChallenge(nullifier: string) {
    const identity = await prisma.zkidIdentity.findUnique({
      where: { nullifier },
      select: { id: true, status: true },
    });
    if (!identity || identity.status !== "ACTIVE") {
      throw new AppError("ZKID identity not found", 404);
    }

    const now = new Date();
    const expiresAt = addSeconds(now, config.zkid.sessionTtlSeconds);
    const challengeId = newChallengeId("session");

    const session = await prisma.zkidSession.create({
      data: {
        identityId: identity.id,
        challengeId,
        lastActivityAt: now,
        expiresAt,
        auditEvents: {
          create: {
            identityId: identity.id,
            eventType: "SESSION_CHALLENGE_ISSUED",
            status: "ISSUED",
            challengeId,
          },
        },
      },
    });

    return {
      challengeId: session.challengeId,
      expiresAt: session.expiresAt,
      serverNonce: crypto.randomBytes(32).toString("hex"),
    };
  }

  async verifySession(input: SessionVerifyInput) {
    const session = await prisma.zkidSession.findUnique({
      where: { challengeId: input.challengeId },
      include: { identity: true },
    });

    if (!session || session.identity.nullifier !== input.nullifier) {
      throw new AppError("Invalid ZKID session challenge", 401);
    }
    if (session.revokedAt) throw new AppError("ZKID session revoked", 401);
    if (session.expiresAt.getTime() < Date.now()) throw new AppError("ZKID session challenge expired", 401);
    if (Math.abs(Date.now() - input.timestamp) > config.zkid.sessionTtlSeconds * 1000) {
      throw new AppError("ZKID proof timestamp is stale", 401);
    }
    const proofVerification = await verifyProofBoundary("session", input.proof, input.publicSignals);
    if (!proofVerification.accepted) {
      await this.auditSessionFailure(session.id, session.identityId, input, proofVerification.reason);
      throw new AppError("Invalid ZKID proof", 400);
    }

    const token = newSessionToken();
    const now = new Date();
    const expiresAt = addSeconds(now, config.zkid.sessionTtlSeconds);

    await prisma.zkidSession.update({
      where: { id: session.id },
      data: {
        sessionTokenHash: hashValue(token),
        lastActivityAt: now,
        expiresAt,
        auditEvents: {
          create: {
            identityId: session.identityId,
            eventType: "SESSION_PROOF_VERIFIED",
            status: proofVerification.status,
            verificationKeyId: proofVerification.verificationKeyId,
            challengeId: input.challengeId,
            proofHash: hashValue(input.proof),
            publicSignalsHash: hashValue(input.publicSignals),
            reason: proofVerification.reason,
          },
        },
      },
    });
    if (session.identity.userId) {
      await blockchain.userLoggedOn({
        userId: session.identity.userId,
        identityId: session.identityId,
        method: "zkid_session_verified",
        sessionId: session.id,
      });
    }

    return {
      zkidSessionToken: token,
      expiresAt,
      identity: {
        identityLayer: session.identity.identityLayer,
        nationality: session.identity.nationality,
        region: session.identity.region,
      },
      proofVerification: proofVerification.mode,
    };
  }

  async recordActivity(token: string, lastActivityAt: number) {
    const session = await this.findActiveSessionByToken(token);
    const now = new Date();
    const clientActivity = new Date(lastActivityAt);
    const nextActivity = clientActivity.getTime() > now.getTime() ? now : clientActivity;
    const expiresAt = addSeconds(now, config.zkid.sessionTtlSeconds);

    await prisma.zkidSession.update({
      where: { id: session.id },
      data: {
        lastActivityAt: nextActivity,
        expiresAt,
      },
    });

    return { expiresAt };
  }

  async logout(token: string) {
    const session = await this.findActiveSessionByToken(token);
    const revokedAt = new Date();
    const revoked = await prisma.zkidSession.update({
      where: { id: session.id },
      data: {
        revokedAt,
        auditEvents: {
          create: {
            identityId: session.identityId,
            eventType: "SESSION_LOGOUT",
            status: "REVOKED",
            challengeId: session.challengeId,
          },
        },
      },
      include: { identity: { select: { userId: true } } },
    });
    if (revoked.identity.userId) {
      await blockchain.userLoggedOff({ userId: revoked.identity.userId, identityId: revoked.identityId, method: "zkid_session_logout", sessionId: revoked.id });
    }
    return { revoked: true };
  }

  private async findActiveSessionByToken(token: string) {
    if (!token.startsWith(ZKID_TOKEN_PREFIX)) throw new AppError("Invalid ZKID session token", 401);

    const session = await prisma.zkidSession.findUnique({
      where: { sessionTokenHash: hashValue(token) },
    });
    if (!session || session.revokedAt) throw new AppError("Invalid ZKID session token", 401);
    if (session.expiresAt.getTime() < Date.now()) throw new AppError("ZKID session expired", 401);
    return session;
  }

  private async auditEnrollmentFailure(input: EnrollmentSubmitInput, reason: string) {
    await prisma.zkidProofAuditEvent.create({
      data: {
        eventType: "ENROLLMENT_PROOF_VERIFIED",
        status: "REJECTED",
        challengeId: input.challengeId,
        proofHash: hashValue(input.proof),
        publicSignalsHash: hashValue(input.publicSignals),
        reason,
      },
    });
  }

  private async auditSessionFailure(
    sessionId: string,
    identityId: string,
    input: SessionVerifyInput,
    reason: string
  ) {
    await prisma.zkidProofAuditEvent.create({
      data: {
        identityId,
        sessionId,
        eventType: "SESSION_PROOF_VERIFIED",
        status: "REJECTED",
        challengeId: input.challengeId,
        proofHash: hashValue(input.proof),
        publicSignalsHash: hashValue(input.publicSignals),
        reason,
      },
    });
  }
}

export const zkidService = new ZkidService();
