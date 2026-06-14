"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth";
import { API_URL, getToken as getAuthToken } from "@/lib/api";

// Registers the device FCM token with the backend when running inside the
// Iswi Android app. Uses __iswiNative.getFcmToken() — a JavascriptInterface
// injected by MainActivity that persists across page navigations.
// No-op in any other environment.
export default function AndroidBridge() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const registered = useRef(false);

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
    native.requestNotificationPermission?.();

    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const registerToken = () => {
      if (cancelled || registered.current) return;
      attempts += 1;
      const token: string = native.requestFcmToken?.() || native.getFcmToken?.() || "";
      if (!token) {
        if (attempts < 8) timer = setTimeout(registerToken, 1500);
        return;
      }

      fetch(`${API_URL}/users/me/fcm-token`, {
        method:  "PUT",
        headers: {
          "Content-Type":  "application/json",
          "Authorization": `Bearer ${authToken}`,
        },
        body: JSON.stringify({ token }),
      })
        .then(res => {
          if (res.ok) registered.current = true;
          else if (attempts < 8) timer = setTimeout(registerToken, 1500);
        })
        .catch(() => {
          if (attempts < 8) timer = setTimeout(registerToken, 1500);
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

  return null;
}
