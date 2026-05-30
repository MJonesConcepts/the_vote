import { API_URL, type ApiResponse } from "@/lib/api";

export type ZkidPlatform = "android" | "ios";

export type ZkidCapabilityStatus = {
  supported: boolean;
  platform?: ZkidPlatform;
  isPhysicalDevice?: boolean;
  hasCamera?: boolean;
  hasBiometricHardware?: boolean;
  hasBiometricEnrollment?: boolean;
  attestationAvailable?: boolean;
  reason?: string;
};

export type ZkidBackendStatus = {
  enabled: boolean;
  enrollmentRequired: boolean;
  allowPasswordFallback: boolean;
  sessionTtlSeconds: number;
  mobileEnrollmentRequired: boolean;
  supportedPlatforms: ZkidPlatform[];
  proofVerification?: "placeholder" | "enabled";
};

export type ZkidNativeBridge = {
  getCapabilityStatus?: () => ZkidCapabilityStatus | string | Promise<ZkidCapabilityStatus | string>;
};

const missingNativeBridge: ZkidCapabilityStatus = {
  supported: false,
  reason: "ZKID enrollment must be completed in the Iswi mobile app on a physical Android or iOS device.",
};

export async function getZkidCapabilityStatus(): Promise<ZkidCapabilityStatus> {
  if (typeof window === "undefined") return missingNativeBridge;

  const native = (window as any).__iswiZkid as ZkidNativeBridge | undefined;
  if (!native?.getCapabilityStatus) return missingNativeBridge;

  try {
    const result = await native.getCapabilityStatus();
    const parsed = typeof result === "string" ? JSON.parse(result) : result;
    return {
      supported: Boolean(parsed.supported),
      platform: parsed.platform,
      isPhysicalDevice: Boolean(parsed.isPhysicalDevice),
      hasCamera: Boolean(parsed.hasCamera),
      hasBiometricHardware: Boolean(parsed.hasBiometricHardware),
      hasBiometricEnrollment: Boolean(parsed.hasBiometricEnrollment),
      attestationAvailable: Boolean(parsed.attestationAvailable),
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
