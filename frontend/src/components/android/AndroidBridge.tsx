"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth";
import { API_URL, getToken as getAuthToken } from "@/lib/api";
import { Button } from "@/components/ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type AndroidCallReadiness = {
  batteryOptimizationsIgnored?: boolean;
  canUseFullScreenIntent?: boolean;
};

const CALL_READINESS_COMPLETE_KEY = "iswi_android_call_readiness_complete_v1";
const ANDROID_DEVICE_ID_KEY = "iswi_android_device_id_v1";

function getAndroidDeviceId() {
  if (typeof window === "undefined") return "";
  const existing = window.localStorage.getItem(ANDROID_DEVICE_ID_KEY);
  if (existing) return existing;
  const generated =
    typeof window.crypto?.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `android-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  window.localStorage.setItem(ANDROID_DEVICE_ID_KEY, generated);
  return generated;
}
const PROD_HOSTS = new Set(["home.iswi.co.za", "www.iswi.co.za", "iswi.co.za"]);

function isProdHost() {
  return typeof window !== "undefined" && PROD_HOSTS.has(window.location.hostname);
}

function resolveBlockchainUrl() {
  if (isProdHost()) return "https://api.iswi.co.za/blockchain";
  if (process.env.NEXT_PUBLIC_BLOCKCHAIN_URL) return process.env.NEXT_PUBLIC_BLOCKCHAIN_URL;
  if (API_URL.includes("api-staging.iswi.co.za")) return "https://api-staging.iswi.co.za/blockchain";
  if (API_URL.includes("localhost") || API_URL.includes("127.0.0.1")) return API_URL.replace(/\/api\/v1$/, "/blockchain");
  return "https://api.iswi.co.za/blockchain";
}

const BLOCKCHAIN_URL = resolveBlockchainUrl();

// Registers the device FCM token with the backend when running inside the
// Iswi-Linc Android app. Uses __iswiNative.getFcmToken() — a JavascriptInterface
// injected by MainActivity that persists across page navigations.
// No-op in any other environment.
export default function AndroidBridge() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();
  const registered = useRef(false);
  const promptedThisSession = useRef(false);
  const [showCallReadinessPrompt, setShowCallReadinessPrompt] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const native = (window as any).__iswiNative;
    if (!native) return;
    native.setApiUrl?.(API_URL);
    native.setChainUrl?.(BLOCKCHAIN_URL);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      registered.current = false;
      if (typeof window !== "undefined") {
        (window as any).__iswiNative?.clearAuthToken?.();
      }
      return;
    }
    if (registered.current) return;
    if (typeof window === "undefined") return;

    const native = (window as any).__iswiNative;
    if (!native) return;

    const authToken = getAuthToken();
    if (!authToken) return;

    native.setAuthToken?.(authToken);
    native.setApiUrl?.(API_URL);
    native.setChainUrl?.(BLOCKCHAIN_URL);
    native.requestNotificationPermission?.();

    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    native.refreshFcmToken?.();

    const registerToken = () => {
      if (cancelled || registered.current) return;
      attempts += 1;
      const token: string = native.getFcmToken?.() || "";
      if (!token) {
        if (attempts < 12) timer = setTimeout(registerToken, 1500);
        return;
      }

      const headers = {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${authToken}`,
      };
      const deviceId = getAndroidDeviceId();

      Promise.all([
        fetch(`${API_URL}/users/me/fcm-token`, {
          method: "PUT",
          headers,
          body: JSON.stringify({ token }),
        }),
        fetch(`${API_URL}/auth/mobile-devices`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            platform: "android",
            deviceId,
            deviceName: navigator.userAgent.slice(0, 120),
            pushToken: token,
            pushProvider: "FCM",
          }),
        }),
      ])
        .then(([userTokenRes, deviceRes]) => {
          if (userTokenRes.ok && deviceRes.ok) registered.current = true;
          else if (attempts < 12) timer = setTimeout(registerToken, 1500);
        })
        .catch(() => {
          if (attempts < 12) timer = setTimeout(registerToken, 1500);
        });
    };

    registerToken();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (typeof window === "undefined") return;
    const native = (window as any).__iswiNative;
    if (!native?.getPendingCall) return;

    const consumePendingCall = () => {
      let raw = "";
      try {
        raw = native.getPendingCall?.() || "";
      } catch {
        return;
      }
      if (!raw) return;

      try {
        const parsed = JSON.parse(raw);
        const fromUserId = String(parsed?.fromUserId || parsed?.callerId || "").trim();
        if (!fromUserId) return;
        sessionStorage.setItem("iswi_pending_call", raw);
        router.push(`/memos?user=${encodeURIComponent(fromUserId)}&call=1`);
      } catch {
        // ignore malformed native payloads
      }
    };

    consumePendingCall();
    const interval = window.setInterval(consumePendingCall, 1000);
    window.addEventListener("iswi:native-call-accepted", consumePendingCall);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("iswi:native-call-accepted", consumePendingCall);
    };
  }, [isAuthenticated, router]);

  useEffect(() => {
    if (!isAuthenticated) {
      promptedThisSession.current = false;
      setShowCallReadinessPrompt(false);
      return;
    }
    if (typeof window === "undefined") return;
    if (promptedThisSession.current) return;
    if (window.localStorage.getItem(CALL_READINESS_COMPLETE_KEY) === "true") return;

    const timer = window.setTimeout(() => {
      const native = (window as any).__iswiNative;
      if (!native?.getCallReadiness) return;

      try {
        const readiness = JSON.parse(native.getCallReadiness?.() || "{}") as AndroidCallReadiness;
        const ready = Boolean(readiness.canUseFullScreenIntent && readiness.batteryOptimizationsIgnored);
        if (ready) {
          window.localStorage.setItem(CALL_READINESS_COMPLETE_KEY, "true");
          return;
        }

        promptedThisSession.current = true;
        setShowCallReadinessPrompt(true);
        if (pathname !== "/settings") {
          router.replace("/settings?tab=call-readiness");
        }
      } catch {
        // Avoid blocking app use if native readiness data is unavailable or malformed.
      }
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [isAuthenticated, pathname, router]);

  const openCallReadinessSettings = () => {
    setShowCallReadinessPrompt(false);
    router.replace("/settings?tab=call-readiness");
  };

  return (
    <Dialog open={showCallReadinessPrompt} onOpenChange={setShowCallReadinessPrompt}>
      <DialogContent className="max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Android Call Readiness</DialogTitle>
          <DialogDescription>
            To receive Iswi-Linc calls reliably, Android requires two manual settings: full-screen
            incoming-call UI and unrestricted battery use. These settings are mandatory if you want
            calls to ring, wake the screen, and open the answer flow.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
          <p>1. Tap Full-screen and allow Iswi-Linc to show incoming calls.</p>
          <p>2. Tap Battery and allow unrestricted or ignored battery optimization.</p>
          <p>3. Return to Settings and tap Refresh until both show Allowed.</p>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => setShowCallReadinessPrompt(false)}>
            Later
          </Button>
          <Button type="button" onClick={openCallReadinessSettings}>
            Open setup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
