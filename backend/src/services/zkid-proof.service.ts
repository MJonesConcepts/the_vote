import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { groth16 } from "snarkjs";
import config from "../config/index.js";

type ProofKind = "enrollment" | "session";

type CachedVerificationKey = {
  filePath: string;
  key: unknown;
  keyId: string;
};

type Groth16VerificationResult = {
  configured: boolean;
  accepted: boolean;
  verificationKeyId?: string;
  reason: string;
};

const keyCache = new Map<string, CachedVerificationKey>();

function getVerificationKeyFile(kind: ProofKind) {
  const proofConfig = config.zkid.proof;
  return kind === "enrollment"
    ? proofConfig.enrollmentGroth16VerificationKeyFile
    : proofConfig.sessionGroth16VerificationKeyFile;
}

export function isGroth16VerifierConfigured(kind?: ProofKind) {
  if (!kind) {
    return Boolean(
      config.zkid.proof.enrollmentGroth16VerificationKeyFile ||
        config.zkid.proof.sessionGroth16VerificationKeyFile ||
        config.zkid.proof.groth16VerificationKeyFile
    );
  }
  return Boolean(getVerificationKeyFile(kind));
}

export async function verifyGroth16Proof(
  kind: ProofKind,
  proof: unknown,
  publicSignals: string[]
): Promise<Groth16VerificationResult> {
  const keyFile = getVerificationKeyFile(kind);
  if (!keyFile) {
    return {
      configured: false,
      accepted: false,
      reason: "Groth16 verification key is not configured",
    };
  }

  const verificationKey = await loadVerificationKey(keyFile);
  try {
    const accepted = await groth16.verify(verificationKey.key, publicSignals, proof);
    return {
      configured: true,
      accepted,
      verificationKeyId: verificationKey.keyId,
      reason: accepted ? "Groth16 proof verified" : "Groth16 proof rejected",
    };
  } catch (error) {
    return {
      configured: true,
      accepted: false,
      verificationKeyId: verificationKey.keyId,
      reason: error instanceof Error ? `Groth16 proof verification failed: ${error.message}` : "Groth16 proof verification failed",
    };
  }
}

async function loadVerificationKey(keyFile: string): Promise<CachedVerificationKey> {
  const filePath = path.resolve(keyFile);
  const cached = keyCache.get(filePath);
  if (cached) return cached;

  const raw = await fs.readFile(filePath, "utf8");
  const key = JSON.parse(raw) as unknown;
  const keyId = config.zkid.proof.groth16VerificationKeyId || `groth16:${hashValue(raw)}`;
  const loaded = { filePath, key, keyId };
  keyCache.set(filePath, loaded);
  return loaded;
}

function hashValue(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}
