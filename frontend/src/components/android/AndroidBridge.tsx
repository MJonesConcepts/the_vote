"use client";

import { useEffect, useRef } from "react";
import { useAuthStore } from "@/store/auth";
import { API_URL, getToken as getAuthToken } from "@/lib/api";

// Registers the device FCM token with the backend when running inside the
// Iswi Android app (Capacitor WebView). No-op in any other environment.
export default function AndroidBridge() {
  const { isAuthenticated } = useAuthStore();
  const registered = useRef(false);

  const registerToken = async (token: string) => {
    if (!token || registered.current) return;
    const authToken = getAuthToken();
    if (!authToken) return;
    try {
      const res = await fetch(`${API_URL}/users/me/fcm-token`, {
        method:  "PUT",
        headers: {
          "Content-Type":  "application/json",
          "Authorization": `Bearer ${authToken}`,
        },
        body: JSON.stringify({ token }),
      });
      if (res.ok) registered.current = true;
    } catch {}
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    if (typeof window === "undefined") return;

    const cap = (window as any).Capacitor;
    const isNative = cap?.isNativePlatform?.() || !!(window as any).__iswiFcmToken;
    if (!isNative) return;

    // Try immediately if token already injected
    const existingToken = (window as any).__iswiFcmToken;
    if (existingToken) {
      void registerToken(existingToken);
      return;
    }

    // Otherwise wait for MainActivity to inject it
    const onReady = () => {
      const token = (window as any).__iswiFcmToken;
      if (token) void registerToken(token);
    };
    window.addEventListener("iswi:fcm-token-ready", onReady);
    return () => window.removeEventListener("iswi:fcm-token-ready", onReady);
  }, [isAuthenticated]);

  return null;
}
