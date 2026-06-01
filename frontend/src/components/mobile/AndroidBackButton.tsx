"use client";

import { useEffect } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

export default function AndroidBackButton() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return;
    if (!Capacitor.isPluginAvailable("App")) return;

    const listener = App.addListener("backButton", ({ canGoBack }) => {
      try {
        if (canGoBack) {
          window.history.back();
          return;
        }

        void App.minimizeApp();
      } catch {
        window.history.back();
      }
    });

    return () => {
      void listener.then((handle) => handle.remove()).catch(() => {});
    };
  }, []);

  return null;
}
