"use client";

import { useEffect } from "react";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Device } from "@capacitor/device";
import type { ZkidCapabilityStatus } from "@/lib/zkid";

const IswiZkid = registerPlugin<{
  getCapabilityStatus: () => Promise<ZkidCapabilityStatus>;
}>("IswiZkid");

declare global {
  interface Window {
    __iswiMobileShell?: {
      platform: string;
      model?: string;
      operatingSystem?: string;
      osVersion?: string;
      isNativePlatform: boolean;
    };
    __iswiZkid?: {
      getCapabilityStatus: () => Promise<ZkidCapabilityStatus>;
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
        if (Capacitor.getPlatform() === "android") {
          window.__iswiZkid = {
            getCapabilityStatus: () => IswiZkid.getCapabilityStatus(),
          };
        }
      })
      .catch(() => {
        window.__iswiMobileShell = {
          platform: Capacitor.getPlatform(),
          isNativePlatform: true,
        };
        if (Capacitor.getPlatform() === "android") {
          window.__iswiZkid = {
            getCapabilityStatus: () => IswiZkid.getCapabilityStatus(),
          };
        }
      });
  }, []);

  return null;
}
