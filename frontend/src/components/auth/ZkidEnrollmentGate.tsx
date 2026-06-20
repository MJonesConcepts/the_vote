"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui";
import { ENABLE_ZKID } from "@/lib/flags";
import ExpandableText from "@/components/text/ExpandableText";
import {
  fetchZkidStatus,
  getZkidCapabilityStatus,
  reportZkidDeviceCheck,
  type ZkidBackendStatus,
  type ZkidCapabilityStatus,
} from "@/lib/zkid";

type ZkidEnrollmentGateProps = {
  onReadyChange?: (ready: boolean) => void;
  onBlockingChange?: (blocking: boolean) => void;
};

export default function ZkidEnrollmentGate({ onReadyChange, onBlockingChange }: ZkidEnrollmentGateProps) {
  const [backendStatus, setBackendStatus] = useState<ZkidBackendStatus | null>(null);
  const [status, setStatus] = useState<ZkidCapabilityStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const checkReadiness = async () => {
    setLoading(true);
    setError(null);
    try {
      const zkidStatus = await fetchZkidStatus();
      setBackendStatus(zkidStatus.data);
      const blocksSignup = Boolean(
        zkidStatus.data.enabled &&
          zkidStatus.data.enrollmentRequired &&
          !zkidStatus.data.allowPasswordFallback
      );
      onBlockingChange?.(blocksSignup);

      if (!zkidStatus.data.enabled || !zkidStatus.data.enrollmentRequired) {
        onReadyChange?.(true);
        setLastCheckedAt(new Date().toLocaleTimeString());
        return;
      }

      const nextStatus = await getZkidCapabilityStatus();
      const deviceCheck = await reportZkidDeviceCheck(nextStatus);
      const verifiedStatus: ZkidCapabilityStatus = {
        ...nextStatus,
        supported: deviceCheck.data.supported,
        attestationAvailable: deviceCheck.data.attestationAvailable,
        attestationVerified: Boolean(deviceCheck.data.attestation?.verified),
        reason: deviceCheck.data.reason || deviceCheck.data.attestation?.reason || nextStatus.reason,
      };
      setStatus(verifiedStatus);
      onReadyChange?.(verifiedStatus.supported || zkidStatus.data.allowPasswordFallback);
      setLastCheckedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to check ZKID readiness.");
      onReadyChange?.(false);
      onBlockingChange?.(true);
      setLastCheckedAt(new Date().toLocaleTimeString());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!ENABLE_ZKID) {
      onReadyChange?.(true);
      onBlockingChange?.(false);
      return;
    }
    checkReadiness();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!ENABLE_ZKID) return null;

  const enrollmentRequired = Boolean(backendStatus?.enabled && backendStatus.enrollmentRequired);
  const ready = Boolean(status?.supported);
  const platformReady = Boolean(
    status?.platform && backendStatus?.supportedPlatforms?.includes(status.platform)
  );
  const platformLabel =
    status?.platform === "android" ? "Android app" :
    status?.platform === "ios" ? "iOS app" :
    "Mobile app";
  const backendAllowsSignup = backendStatus ? !backendStatus.enabled || !backendStatus.enrollmentRequired : false;
  const passwordFallback = Boolean(backendStatus?.allowPasswordFallback);

  if (backendAllowsSignup) return null;

  return (
    <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 h-9 w-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0">
          {ready ? <ShieldCheck className="h-5 w-5" /> : <Smartphone className="h-5 w-5" />}
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-foreground">ZKID mobile enrollment</p>
          <ExpandableText
            className="mt-1 block text-sm text-muted-foreground"
            text="Signup requires the Iswi mobile app on a physical Android or iOS device with camera, biometrics, and device attestation."
          />
        </div>
      </div>

      {enrollmentRequired && status ? (
        <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
          <ReadinessItem label="Physical device" ok={status.isPhysicalDevice} />
          <ReadinessItem label="Camera" ok={status.hasCamera} />
          <ReadinessItem label="Biometrics" ok={status.hasBiometricHardware} />
          <ReadinessItem label="Enrolled biometric" ok={status.hasBiometricEnrollment} />
          <ReadinessItem label="Device attestation" ok={status.attestationVerified} />
          <ReadinessItem label={platformLabel} ok={platformReady} />
        </div>
      ) : null}

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {!ready && status?.reason ? (
        <p className="text-sm text-destructive">{status.reason}</p>
      ) : null}

      {passwordFallback && !ready ? (
        <p className="text-sm text-muted-foreground">
          Password signup fallback is enabled while native ZKID attestation is being completed.
        </p>
      ) : null}

      <Button type="button" variant="secondary" size="sm" onClick={checkReadiness} isLoading={loading}>
        Check this device
      </Button>

      {lastCheckedAt ? (
        <p className="text-xs text-muted-foreground">Last checked: {lastCheckedAt}</p>
      ) : null}
    </div>
  );
}

function ReadinessItem({ label, ok }: { label: string; ok?: boolean }) {
  return (
    <div className={ok ? "text-primary" : "text-muted-foreground"}>
      {ok ? "Ready" : "Needed"}: {label}
    </div>
  );
}
