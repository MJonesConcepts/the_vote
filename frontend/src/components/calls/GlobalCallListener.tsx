"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { io, type Socket } from "socket.io-client";

import { API_URL, getToken, users } from "@/lib/api";
import { showToast } from "@/lib/toast";
import { useAuthStore } from "@/store/auth";
import { Button } from "@/components/ui";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type IncomingCall = {
  conversationId: string;
  fromUserId: string;
  mode: "voice" | "video";
  createdAt: string;
};

export default function GlobalCallListener() {
  const { user, isAuthenticated, clearLocalSession } = useAuthStore();
  const pathname = usePathname();
  const router = useRouter();

  const socketRef = useRef<Socket | null>(null);
  const ringAudioRef = useRef<HTMLAudioElement | null>(null);
  const transportFallbackAppliedRef = useRef(false);

  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const [incomingCallerName, setIncomingCallerName] = useState<string>("");
  const [ringBlocked, setRingBlocked] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setIncomingCall(null);
      return;
    }
    const token = getToken();
    if (!token) return;

    const socketUrl = API_URL.replace(/\/api\/v1\/?$/, "");
    transportFallbackAppliedRef.current = false;
    let socket: Socket;
    const socketPath = "/socket.io";
    const resolveSocketToken = () => getToken() || token;

    const connectSocket = () => {
      return io(socketUrl, {
        path: socketPath,
        auth: { token: resolveSocketToken() },
        transports: ['polling', 'websocket'],
        reconnection: true,
        timeout: 15000,
      });
    };
    try {
      socket = connectSocket();
    } catch {
      return;
    }
    socketRef.current = socket;

    const stopRing = () => {
      const el = ringAudioRef.current;
      if (!el) return;
      try {
        el.pause();
        el.currentTime = 0;
      } catch {
        // ignore
      }
    };

    const startRing = async () => {
      const el = ringAudioRef.current;
      if (!el) return;
      try {
        el.muted = false;
        el.volume = 1;
        await el.play();
        setRingBlocked(false);
      } catch {
        setRingBlocked(true);
      }
    };

    const bindHandlers = (target: Socket) => {
      target.io.on("reconnect_attempt", () => {
        target.auth = { token: resolveSocketToken() };
      });

      target.on("connect_error", (error) => {
        target.auth = { token: resolveSocketToken() };
        const msg = String(error?.message || "").toLowerCase();
        const isTimeout = msg.includes("timeout");

        // Retry current path with polling-first before switching paths.
        if (!transportFallbackAppliedRef.current && isTimeout) {
          transportFallbackAppliedRef.current = true;
          target.io.opts.transports = ['polling', 'websocket'];
          target.io.opts.timeout = 30000;
          try {
            target.disconnect();
          } catch {
            // ignore
          }
          target.connect();
          return;
        }
      });

      target.on("auth:session-revoked", (data: { message?: string }) => {
        stopRing();
        setIncomingCall(null);
        clearLocalSession();
        showToast(
          data?.message || "This session was ended because your account signed in on another device.",
          5000
        );
        try {
          target.disconnect();
        } catch {
          // ignore
        }
        router.replace("/auth/login");
      });

      target.on("call:invite", (data: IncomingCall) => {
        if (!data?.conversationId || !data?.fromUserId) return;
        if (data.fromUserId === user?.id) return;
        if (
          typeof window !== "undefined" &&
          (window as any).__iswiNative &&
          document.visibilityState === "hidden"
        ) return;
        // Electron desktop IPC fires regardless of which page we're on — the
        // memos guard below only prevents the in-app dialog from double-rendering.
        if (typeof window !== "undefined" && (window as any).iswiDesktop) {
          const sendCall = (resolvedName: string) =>
            (window as any).iswiDesktop.incomingCall({
              callerName:     resolvedName,
              callerId:       data.fromUserId,
              conversationId: data.conversationId,
              mode:           data.mode,
            });

          // Try to resolve name; fall back to userId if the API is slow.
          const nameTimeout = setTimeout(() => sendCall(data.fromUserId), 1500);
          import("@/lib/api").then(({ users }) =>
            users.getById(data.fromUserId)
              .then((res: any) => {
                clearTimeout(nameTimeout);
                const u = res?.data;
                sendCall(String(u?.displayName || u?.username || data.fromUserId));
              })
              .catch(() => { clearTimeout(nameTimeout); sendCall(data.fromUserId); })
          );
        }

        // Memos page already has call UI + ring logic; avoid double-handling there.
        if (pathname.startsWith("/memos")) return;

        setIncomingCall({
          conversationId: data.conversationId,
          fromUserId: data.fromUserId,
          mode: data.mode,
          createdAt: data.createdAt,
        });

        window.dispatchEvent(new CustomEvent("iswi:call:incoming", { detail: data }));

        const isElectron = typeof window !== "undefined" && !!(window as any).iswiDesktop;
        if (
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted" &&
          (document.visibilityState !== "visible" || isElectron)
        ) {
          const title = data.mode === "video" ? "Incoming video call" : "Incoming voice call";
          const body = incomingCallerName
            ? `${incomingCallerName} is calling you.`
            : "You have an incoming call.";
          try {
            const notice = new Notification(title, {
              body,
              tag: `call-${data.conversationId}`,
            });
            notice.onclick = () => {
              // Electron desktop: bring window to front when notification is clicked
              if ((window as any).iswiDesktop) {
                (window as any).iswiDesktop.focusWindow();
              } else {
                window.focus();
              }
              router.push(`/memos?user=${encodeURIComponent(data.fromUserId)}&call=1`);
              notice.close();
            };
          } catch {
            // ignore notification failures
          }
        }

        try {
          navigator.vibrate?.([150, 80, 150, 80, 220]);
        } catch {
          // ignore
        }

        void startRing();
      });

      target.on("call:end", (data: { conversationId: string; fromUserId: string }) => {
        if (!data?.conversationId) return;
        setIncomingCall((current) => {
          if (!current) return current;
          if (current.conversationId !== data.conversationId) return current;
          stopRing();
          window.dispatchEvent(new CustomEvent("iswi:call:ended", { detail: data }));
          return null;
        });
      });
    };

    bindHandlers(socket);

    return () => {
      stopRing();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [clearLocalSession, isAuthenticated, pathname, router, user?.id]);

  useEffect(() => {
    if (!incomingCall?.fromUserId) {
      setIncomingCallerName("");
      return;
    }
    let cancelled = false;
    users
      .getById(incomingCall.fromUserId)
      .then((res) => {
        if (cancelled) return;
        const u: any = res?.data;
        const name = String(u?.displayName || u?.username || "Someone");
        setIncomingCallerName(name);
      })
      .catch(() => {
        if (cancelled) return;
        setIncomingCallerName("Someone");
      });
    return () => {
      cancelled = true;
    };
  }, [incomingCall?.fromUserId]);

  return (
    <>
      <audio ref={ringAudioRef} src="/sounds/call-wobble-1s.wav" preload="auto" loop />

      <Dialog
        open={Boolean(incomingCall)}
        onOpenChange={(open) => {
          if (open) return;
          const current = incomingCall;
          setIncomingCall(null);
          if (!current) return;
          try {
            ringAudioRef.current?.pause();
            if (ringAudioRef.current) ringAudioRef.current.currentTime = 0;
          } catch {
            // ignore
          }
          window.dispatchEvent(new CustomEvent("iswi:call:ended", { detail: current }));
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Incoming {incomingCall?.mode === "video" ? "video" : "voice"} call</DialogTitle>
            <DialogDescription>
              {incomingCallerName ? `${incomingCallerName} is calling you.` : "You have an incoming call."}
              {ringBlocked ? " Tap Accept to enable call audio." : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => {
                const current = incomingCall;
                setIncomingCall(null);
                if (!current) return;
                try {
                  ringAudioRef.current?.pause();
                  if (ringAudioRef.current) ringAudioRef.current.currentTime = 0;
                } catch {
                  // ignore
                }
                const socket = socketRef.current;
                if (socket) {
                  socket.emit("call:reject", {
                    toUserId: current.fromUserId,
                    conversationId: current.conversationId,
                  });
                }
                window.dispatchEvent(new CustomEvent("iswi:call:ended", { detail: current }));
              }}
            >
              Decline
            </Button>
            <Button
              onClick={() => {
                const current = incomingCall;
                setIncomingCall(null);
                if (!current) return;

                try {
                  ringAudioRef.current?.pause();
                  if (ringAudioRef.current) ringAudioRef.current.currentTime = 0;
                } catch {
                  // ignore
                }

                try {
                  sessionStorage.setItem("iswi_pending_call", JSON.stringify(current));
                } catch {
                  // ignore
                }

                const socket = socketRef.current;
                if (socket) {
                  socket.emit("call:accept", {
                    toUserId: current.fromUserId,
                    conversationId: current.conversationId,
                  });
                }

                window.dispatchEvent(new CustomEvent("iswi:call:incoming", { detail: current }));
                router.push(`/memos?user=${encodeURIComponent(current.fromUserId)}&call=1`);
              }}
            >
              Accept
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
