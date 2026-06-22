"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, Button } from "@/components/ui";
import { useAuthStore } from "@/store/auth";
import { auth as authApi } from "@/lib/api";
import { completeZkidEnrollment } from "@/lib/zkid";

export default function VerifyEmailPage() {
  const [token, setToken] = useState<string | null>(null);
  const [emailParam, setEmailParam] = useState<string>("");
  const [sent, setSent] = useState(false);
  const [debugVerificationUrl, setDebugVerificationUrl] = useState("");

  const verifyEmail = useAuthStore((s) => s.verifyEmail);

  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState<string>("");
  const [email, setEmail] = useState<string>(emailParam);
  const [resendStatus, setResendStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [zkidSetupToken, setZkidSetupToken] = useState("");
  const [zkidSetupStatus, setZkidSetupStatus] = useState<"idle" | "working" | "done" | "error">("idle");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    setToken(params.get("token"));
    const nextEmail = params.get("email") ?? "";
    setEmailParam(nextEmail);
    setEmail(nextEmail);
    setSent(params.get("sent") === "1");
    setDebugVerificationUrl(params.get("debugVerificationUrl") ?? "");
  }, []);

  useEffect(() => {
    if (!token) return;

    let active = true;
    setStatus("loading");
    verifyEmail(token)
      .then((result) => {
        if (!active) return;
        setEmail(result.email || emailParam);
        setZkidSetupToken(result.needsZkidSetup ? result.zkidSetupToken ?? "" : "");
        setStatus("success");
        setMessage(
          result.needsIdentityVerification
            ? "Your email is verified. Complete identity verification before civic actions are unlocked."
            : result.needsZkidSetup
              ? "Your email is verified. Set up ZKID biometrics to finish your account."
              : "Your Iswi profile has been verified."
        );
      })
      .catch((err) => {
        if (!active) return;
        setStatus("error");
        setMessage(err?.message || "Verification failed.");
      });

    return () => {
      active = false;
    };
  }, [token, verifyEmail, emailParam]);

  return (
    <div className="h-[100dvh] overflow-y-auto px-4 py-6 scrollbar-hide">
      <Card className="p-8 max-w-xl mx-auto text-center">
        {status === "loading" ? (
          <>
            <div className="mx-auto mb-6 h-10 w-10 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            <h1 className="text-2xl font-bold text-foreground mb-2">Verifying your email</h1>
            <p className="text-muted-foreground">This will only take a moment.</p>
          </>
        ) : status === "success" ? (
          <>
            <h1 className="text-2xl font-bold text-foreground mb-2">
              {zkidSetupToken ? "Set up ZKID" : message.includes("identity verification") ? "Identity verification" : "Profile verified"}
            </h1>
            <p className="text-muted-foreground mb-6">
              {zkidSetupToken ? message : message.includes("identity verification") ? message : `${message} You can now sign in.`}
            </p>
            {zkidSetupToken ? (
              <div className="space-y-4">
                <Button
                  type="button"
                  isLoading={zkidSetupStatus === "working"}
                  disabled={zkidSetupStatus === "done"}
                  onClick={async () => {
                    setZkidSetupStatus("working");
                    try {
                      await completeZkidEnrollment(zkidSetupToken);
                      setZkidSetupStatus("done");
                      setMessage("ZKID biometrics are set up for this account. You can now sign in.");
                    } catch (error) {
                      setZkidSetupStatus("error");
                      setMessage(error instanceof Error ? error.message : "Unable to complete ZKID setup.");
                    }
                  }}
                >
                  Set up biometrics
                </Button>
                {zkidSetupStatus === "done" ? (
                  <Link href={`/auth/login?email=${encodeURIComponent(email)}`} className="block">
                    <Button type="button" variant="secondary">Sign in to Iswi-Linc</Button>
                  </Link>
                ) : null}
                {zkidSetupStatus === "error" ? <p className="text-sm text-destructive">{message}</p> : null}
              </div>
            ) : message.includes("identity verification") ? (
              <Link href={`/auth/login?email=${encodeURIComponent(email)}&next=${encodeURIComponent("/settings?tab=identity")}`}>
                <Button type="button">Sign in to verify identity</Button>
              </Link>
            ) : (
              <Link href={`/auth/login?email=${encodeURIComponent(email)}`}>
                <Button type="button">Sign in to Iswi-Linc</Button>
              </Link>
            )}
          </>
        ) : status === "error" ? (
          <>
            <h1 className="text-2xl font-bold text-foreground mb-2">Verification failed</h1>
            <p className="text-muted-foreground mb-6">{message}</p>
            <Link href="/auth/login">
              <Button type="button">Go to Login</Button>
            </Link>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-foreground mb-2">Check your email</h1>
            <p className="text-muted-foreground mb-6">
              {sent
                ? "We sent you a verification link. Open it to finish creating your account."
                : "Open your verification email to finish creating your account."}
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
              {email ? (
                <Button
                  type="button"
                  variant="secondary"
                  isLoading={resendStatus === "sending"}
                  disabled={resendStatus === "sent"}
                  onClick={async () => {
                    setResendStatus("sending");
                    try {
                      const response = await authApi.resendVerification(email);
                      setDebugVerificationUrl(response.data?.verificationUrl ?? "");
                      setResendStatus("sent");
                    } catch {
                      setResendStatus("error");
                    }
                  }}
                >
                  {resendStatus === "sent" ? "Verification email sent" : "Resend verification email"}
                </Button>
              ) : null}
              <Link href="/auth/login">
                <Button type="button">Go to Login</Button>
              </Link>
            </div>
            {resendStatus === "sent" ? (
              <p className="mt-4 text-sm text-primary">Check your inbox and spam folder.</p>
            ) : null}
            {debugVerificationUrl ? (
              <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-left text-sm">
                <p className="font-medium text-amber-600 dark:text-amber-300">Staging verification link</p>
                <p className="mt-1 break-all text-muted-foreground">{debugVerificationUrl}</p>
                <Link href={debugVerificationUrl} className="mt-2 inline-flex text-primary underline underline-offset-2">
                  Open verification link
                </Link>
              </div>
            ) : null}
            {resendStatus === "error" ? (
              <p className="mt-4 text-sm text-destructive">Unable to resend right now. Try again from login.</p>
            ) : null}
          </>
        )}
      </Card>
    </div>
  );
}
