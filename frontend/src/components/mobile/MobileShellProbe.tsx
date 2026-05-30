"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { Device } from "@capacitor/device";

declare global {
  interface Window {
    __iswiMobileShell?: {
      platform: string;
      model?: string;
      operatingSystem?: string;
      osVersion?: string;
      isNativePlatform: boolean;
    };
  }
}

export default function MobileShellProbe() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    Device.getInfo()
      .then((info) => {
        window.__iswiMobileShell = {
          platform: Capacitor.getPlatform(),
          model: info.model,
          operatingSystem: info.operatingSystem,
          osVersion: info.osVersion,
          isNativePlatform: true,
        };
      })
      .catch(() => {
        window.__iswiMobileShell = {
          platform: Capacitor.getPlatform(),
          isNativePlatform: true,
        };
      });
  }, []);

  return null;
}
