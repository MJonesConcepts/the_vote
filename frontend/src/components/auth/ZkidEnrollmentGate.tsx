"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui";
import { ENABLE_ZKID } from "@/lib/flags";
import {
  fetchZkidStatus,
  getZkidCapabilityStatus,
  type ZkidBackendStatus,
  type ZkidCapabilityStatus,
} from "@/lib/zkid";

type ZkidEnrollmentGateProps = {
  onReadyChange?: (ready: boolean) => void;
};

export default function ZkidEnrollmentGate({ onReadyChange }: ZkidEnrollmentGateProps) {
  const [backendStatus, setBackendStatus] = useState<ZkidBackendStatus | null>(null);
  const [status, setStatus] = useState<ZkidCapabilityStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const checkReadiness = async () => {
    setLoading(true);
    setError(null);
    try {
      const zkidStatus = await fetchZkidStatus();
      setBackendStatus(zkidStatus.data);

      if (!zkidStatus.data.enabled || !zkidStatus.data.enrollmentRequired) {
        onReadyChange?.(true);
        return;
      }

      const nextStatus = await getZkidCapabilityStatus();
      setStatus(nextStatus);
      onReadyChange?.(nextStatus.supported);
    } catch {
      setError("Unable to check ZKID readiness.");
      onReadyChange?.(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!ENABLE_ZKID) {
      onReadyChange?.(true);
      return;
    }
    checkReadiness();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!ENABLE_ZKID) return null;

  const enrollmentRequired = Boolean(backendStatus?.enabled && backendStatus.enrollmentRequired);
  const ready = Boolean(status?.supported);
  const backendAllowsSignup = backendStatus ? !backendStatus.enabled || !backendStatus.enrollmentRequired : false;

  if (backendAllowsSignup) return null;

  return (
    <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 h-9 w-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0">
          {ready ? <ShieldCheck className="h-5 w-5" /> : <Smartphone className="h-5 w-5" />}
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-foreground">ZKID mobile enrollment</p>
          <p className="text-sm text-muted-foreground mt-1">
            Signup requires the Iswi mobile app on a physical Android or iOS device with camera, biometrics, and device attestation.
          </p>
        </div>
      </div>

      {enrollmentRequired && status ? (
        <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
          <ReadinessItem label="Physical device" ok={status.isPhysicalDevice} />
          <ReadinessItem label="Camera" ok={status.hasCamera} />
          <ReadinessItem label="Biometrics" ok={status.hasBiometricHardware} />
          <ReadinessItem label="Enrolled biometric" ok={status.hasBiometricEnrollment} />
          <ReadinessItem label="Attestation" ok={status.attestationAvailable} />
          <ReadinessItem label={status.platform ? status.platform.toUpperCase() : "Mobile app"} ok={ready} />
        </div>
      ) : null}

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {!ready && status?.reason ? (
        <p className="text-sm text-destructive">{status.reason}</p>
      ) : null}

      <Button type="button" variant="secondary" size="sm" onClick={checkReadiness} isLoading={loading}>
        Check this device
      </Button>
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
