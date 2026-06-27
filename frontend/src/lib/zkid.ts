import { API_URL, auth, type ApiResponse } from "@/lib/api";
import { Capacitor, registerPlugin } from "@capacitor/core";

export type ZkidPlatform = "android" | "ios";

export type ZkidCapabilityStatus = {
  supported: boolean;
  platform?: ZkidPlatform;
  isPhysicalDevice?: boolean;
  hasCamera?: boolean;
  hasBiometricHardware?: boolean;
  hasBiometricEnrollment?: boolean;
  attestationAvailable?: boolean;
  attestationVerified?: boolean;
  reason?: string;
};

export type ZkidBackendStatus = {
  enabled: boolean;
  enrollmentRequired: boolean;
  allowPasswordFallback: boolean;
  sessionTtlSeconds: number;
  mobileEnrollmentRequired: boolean;
  supportedPlatforms: ZkidPlatform[];
  androidPlayIntegrityConfigured?: boolean;
  proofVerification?: "placeholder" | "required" | "groth16" | "enabled";
};

export type ZkidNativeBridge = {
  getCapabilityStatus?: () => ZkidCapabilityStatus | string | Promise<ZkidCapabilityStatus | string>;
  getPlayIntegrityAttestation?: (
    options: { nonce: string }
  ) => { token: string } | string | Promise<{ token: string } | string>;
  authenticate?: () => { success: boolean } | string | Promise<{ success: boolean } | string>;
};

const IswiZkid = registerPlugin<Required<ZkidNativeBridge>>("IswiZkid");

const missingNativeBridge: ZkidCapabilityStatus = {
  supported: false,
  reason: "ZKID enrollment must be completed in the Iswi mobile app on a physical Android or iOS device.",
};

export async function getZkidCapabilityStatus(): Promise<ZkidCapabilityStatus> {
  if (typeof window === "undefined") return missingNativeBridge;

  const bridge = getNativeBridge();
  if (!bridge?.getCapabilityStatus) return missingNativeBridge;

  try {
    const result = await bridge.getCapabilityStatus();
    const parsed = typeof result === "string" ? JSON.parse(result) : result;
    return {
      supported: Boolean(parsed.supported),
      platform: parsed.platform,
      isPhysicalDevice: Boolean(parsed.isPhysicalDevice),
      hasCamera: Boolean(parsed.hasCamera),
      hasBiometricHardware: Boolean(parsed.hasBiometricHardware),
      hasBiometricEnrollment: Boolean(parsed.hasBiometricEnrollment),
      attestationAvailable: Boolean(parsed.attestationAvailable),
      attestationVerified: Boolean(parsed.attestationVerified),
      reason: parsed.reason,
    };
  } catch {
    return {
      supported: false,
      reason: "Unable to read ZKID device readiness from the native app.",
    };
  }
}

export async function fetchZkidStatus() {
  const response = await fetch(`${API_URL}/zkid/status`);
  if (!response.ok) throw new Error("Unable to load ZKID status");
  return (await response.json()) as ApiResponse<ZkidBackendStatus>;
}

export async function reportZkidDeviceCheck(status: ZkidCapabilityStatus) {
  const attestation = await getPlayIntegrityAttestation(status);
  const response = await fetch(`${API_URL}/zkid/device-check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...status,
      ...attestation,
      checkedAt: new Date().toISOString(),
      source: "signup-readiness-gate",
    }),
  });

  if (!response.ok) throw new Error("Unable to record ZKID device check");
  return (await response.json()) as ApiResponse<{
    supported: boolean;
    attestationAvailable: boolean;
    reason: string;
    attestation?: {
      verified: boolean;
      reason: string;
      appRecognitionVerdict?: string;
      deviceRecognitionVerdict?: string[];
    };
  }>;
}

export async function completeZkidEnrollment(setupToken: string) {
  const backendStatus = await fetchZkidStatus();
  if (!backendStatus.data.enabled || !backendStatus.data.enrollmentRequired) return;

  const status = await getZkidCapabilityStatus();
  const deviceCheck = await reportZkidDeviceCheck(status);
  if (!status.supported || !deviceCheck.data.supported) {
    throw new Error(deviceCheck.data.reason || status.reason || "This device is not ready for ZKID setup.");
  }

  const bridge = getNativeBridge();
  if (!bridge?.authenticate) {
    throw new Error("ZKID setup requires the Iswi-Linc mobile app with biometrics enabled.");
  }

  const authResult = await bridge.authenticate();
  const parsedAuth = typeof authResult === "string" ? JSON.parse(authResult) : authResult;
  if (!parsedAuth?.success) throw new Error("Biometric setup was not completed.");

  const attestation = await getPlayIntegrityAttestation(status);
  const challengeResponse = await fetch(`${API_URL}/zkid/enrollment/challenge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      platform: status.platform ?? "android",
      deviceAttestation: attestation.attestationToken ?? JSON.stringify({
        platform: status.platform,
        isPhysicalDevice: status.isPhysicalDevice,
        attestationVerified: deviceCheck.data.attestation?.verified,
      }),
    }),
  });
  if (!challengeResponse.ok) throw new Error("Unable to start ZKID enrollment.");
  const challengePayload = (await challengeResponse.json()) as ApiResponse<{ challengeId: string }>;
  const challengeId = challengePayload.data.challengeId;

  const nullifier = randomHex(32);
  const commitment = randomHex(32);
  const helperData = randomHex(32);
  const submitResponse = await fetch(`${API_URL}/zkid/enrollment/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      setupToken,
      nullifier,
      commitment,
      helperData,
      challengeId,
      nationality: "ZA",
      region: "Mobile",
      proof: {
        placeholder: true,
        biometricConfirmed: true,
        attestationVerified: Boolean(deviceCheck.data.attestation?.verified),
      },
      publicSignals: [nullifier, commitment, challengeId],
    }),
  });

  if (!submitResponse.ok) {
    const payload = await submitResponse.json().catch(() => null);
    throw new Error(payload?.message || "Unable to complete ZKID setup.");
  }

  return (await submitResponse.json()) as ApiResponse<{
    identityId: string;
    nullifier: string;
    status: string;
  }>;
}

export async function requireZkidLoginUnlock(emailOrUsername?: string) {
  const backendStatus = await fetchZkidStatus().catch(() => null);
  let zkidRequired = Boolean(
    backendStatus?.data?.enabled &&
      backendStatus.data.enrollmentRequired
  );
  if (zkidRequired && emailOrUsername?.trim()) {
    const policy = await auth.loginPolicy(emailOrUsername).catch(() => null);
    if (policy) {
      if (policy.data.zkidSetupRequired) return;
      zkidRequired = Boolean(policy.data.zkidRequired);
    }
  }
  if (!zkidRequired) return;

  const bridge = getNativeBridge();
  if (!bridge?.authenticate) {
    if (!isNativeZkidApp() && backendStatus?.data?.allowPasswordFallback) return;
    throw new Error("ZKID sign-in requires the Iswi-Linc mobile app with biometrics enabled.");
  }

  try {
    const result = await bridge.authenticate();
    const parsed = typeof result === "string" ? JSON.parse(result) : result;
    if (!parsed?.success) throw new Error("Biometric authentication was not completed.");
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : "Biometric authentication was not completed.");
  }
}

export function isNativeZkidApp() {
  if (typeof window === "undefined") return false;
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

async function getPlayIntegrityAttestation(status: ZkidCapabilityStatus) {
  if (
    status.platform !== "android" ||
    !status.isPhysicalDevice ||
    !status.hasCamera ||
    !status.hasBiometricHardware ||
    !status.hasBiometricEnrollment
  ) {
    return {};
  }

  const bridge = getNativeBridge();
  if (!bridge?.getPlayIntegrityAttestation) return {};

  const nonce = createNonce();
  try {
    const result = await bridge.getPlayIntegrityAttestation({ nonce });
    const parsed = typeof result === "string" ? JSON.parse(result) : result;
    return {
      attestationNonce: nonce,
      attestationToken: parsed.token,
      attestationAvailable: Boolean(parsed.token),
    };
  } catch {
    return {
      attestationAvailable: false,
      reason: "Unable to request Android Play Integrity attestation from this device.",
    };
  }
}

function getNativeBridge(): ZkidNativeBridge | null {
  if (typeof window === "undefined") return null;
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android") return IswiZkid;
  const native = (window as any).__iswiZkid as ZkidNativeBridge | undefined;
  if (native?.getCapabilityStatus || native?.getPlayIntegrityAttestation) return native;
  return null;
}

function createNonce() {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function randomHex(byteLength: number) {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return `0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}
