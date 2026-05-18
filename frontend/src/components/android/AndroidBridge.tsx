"use client";

import { useEffect, useRef } from "react";
import { useAuthStore } from "@/store/auth";
import { API_URL, getToken } from "@/lib/api";

// Registers the device FCM token with the backend when running inside the
// Iswi Android app (Capacitor WebView). No-op in any other environment.
export default function AndroidBridge() {
  const { isAuthenticated } = useAuthStore();
  const registered = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || registered.current) return;
    if (typeof window === "undefined") return;

    const cap = (window as any).Capacitor;
    if (!cap?.isNativePlatform()) return;

    const IswiPlugin = cap.Plugins?.IswiPlugin;
    if (!IswiPlugin) return;

    IswiPlugin.getFcmToken()
      .then(({ token }: { token: string }) => {
        if (!token) return;
        const authToken = getToken();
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
