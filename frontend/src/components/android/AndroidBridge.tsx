"use client";

import { useEffect, useRef } from "react";
import { useAuthStore } from "@/store/auth";
import { API_URL, getToken as getAuthToken } from "@/lib/api";

// Registers the device FCM token with the backend when running inside the
// Iswi Android app. Uses __iswiNative.getFcmToken() — a JavascriptInterface
// injected by MainActivity that persists across page navigations.
// No-op in any other environment.
export default function AndroidBridge() {
  const { isAuthenticated } = useAuthStore();
  const registered = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || registered.current) return;
    if (typeof window === "undefined") return;

    const native = (window as any).__iswiNative;
    if (!native) return;

    const token: string = native.getFcmToken?.() || "";
    if (!token) return;

    const authToken = getAuthToken();
    if (!authToken) return;

    fetch(`${API_URL}/users/me/fcm-token`, {
      method:  "PUT",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${authToken}`,
      },
      body: JSON.stringify({ token }),
    })
      .then(res => { if (res.ok) registered.current = true; })
      .catch(() => {});
  }, [isAuthenticated]);

  return null;
}
