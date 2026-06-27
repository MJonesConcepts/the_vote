"use client";

import { useEffect } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

function routeFromAppUrl(rawUrl?: string | null) {
  if (!rawUrl) return;

  try {
    const url = new URL(rawUrl);
    let nextPath = url.pathname || "/";

    if (url.protocol === "co.iswi_linc.app:" && url.hostname && url.hostname !== "open") {
      nextPath = `/${url.hostname}${url.pathname}`;
    }

    const next = `${nextPath}${url.search}${url.hash}`;
    if (!next.startsWith("/")) return;
    window.location.assign(next);
  } catch {
    // Ignore malformed launch URLs.
  }
}

export default function MobileDeepLinkHandler() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    if (!Capacitor.isPluginAvailable("App")) return;

    void App.getLaunchUrl().then((result) => routeFromAppUrl(result?.url)).catch(() => {});

    const listener = App.addListener("appUrlOpen", (event) => {
      routeFromAppUrl(event.url);
    });

    return () => {
      void listener.then((handle) => handle.remove()).catch(() => {});
    };
  }, []);

  return null;
}