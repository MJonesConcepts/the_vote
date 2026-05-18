"use client";

import { useEffect, useRef } from "react";
import { useAuthStore } from "@/store/auth";
import { API_URL, getToken as getAuthToken } from "@/lib/api";

// Registers the device FCM token with the backend when running inside the
// Iswi Android app (Capacitor WebView). No-op in any other environment.
export default function AndroidBridge() {
  const { isAuthenticated } = useAuthStore();
  const registered = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || registered.current) return;
    if (typeof window === "undefined") return;

    const cap = (window as any).Capacitor;
    const isNative = cap?.isNativePlatform?.() || !!(window as any).__iswiFcmToken;
    if (!isNative) return;

    // Try Capacitor plugin first, fall back to the token injected directly by MainActivity
    const getToken = async (): Promise<string> => {
      const direct = (window as any).__iswiFcmToken;
      if (direct) return direct;
      const IswiPlugin = cap?.Plugins?.IswiPlugin;
      if (!IswiPlugin) return "";
      const { token } = await IswiPlugin.getFcmToken();
      return token || "";
    };

    getToken()
      .then((token: string) => {
        if (!token) return;
        const authToken = getAuthToken();
        if (!authToken) return;
        return fetch(`${API_URL}/users/me/fcm-token`, {
          method:  "PUT",
          headers: {
            "Content-Type":  "application/json",
            "Authorization": `Bearer ${authToken}`,
          },
          body: JSON.stringify({ token }),
        });
      })
      .then((res: Response | undefined) => {
        if (res?.ok) registered.current = true;
      })
      .catch(() => {});
  }, [isAuthenticated]);

  return null;
}
