"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import { Mail, Lock, Eye, EyeOff, ChevronRight } from "lucide-react";
import { Card, Button, Input } from "@/components/ui";
import { useAuthStore } from "@/store/auth";
import { ApiError, auth as authApi } from "@/lib/api";
import { completeZkidEnrollment } from "@/lib/zkid";

function getOAuthBase() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
  return apiUrl.replace(/\/api\/v1\/?$/, '/api/v1/auth/oauth');
}

type LoginField = "emailOrUsername" | "password";

export default function LoginPage() {
  const router = useRouter();

  // assuming your zustand store exposes `login`
  const login = useAuthStore((s) => s.login);
  const acceptAuthPayload = useAuthStore((s) => s.acceptAuthPayload);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const [emailOrUsername, setEmailOrUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<LoginField, string>>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const [resendStatus, setResendStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [resendError, setResendError] = useState("");
  const [debugVerificationUrl, setDebugVerificationUrl] = useState("");
  const [zkidSetupToken, setZkidSetupToken] = useState("");
  const [zkidSetupRecoverable, setZkidSetupRecoverable] = useState(false);
  const [zkidSetupStatus, setZkidSetupStatus] = useState<"idle" | "working" | "done" | "error">("idle");
  const [nextPath, setNextPath] = useState("/feed");
  const [approvalChallengeId, setApprovalChallengeId] = useState("");
  const [approvalStatus, setApprovalStatus] = useState<"idle" | "pending" | "approved" | "rejected" | "expired" | "error">("idle");

  useEffect(() => {
    if (isAuthenticated) {
      router.push(nextPath);
    }
  }, [isAuthenticated, nextPath, router]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const email = params.get("email");
    const requestedNext = params.get("next");
    if (email) setEmailOrUsername(email);
    if (requestedNext && requestedNext.startsWith("/") && !requestedNext.startsWith("//")) {
      setNextPath(requestedNext);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    setUnverifiedEmail("");
    setZkidSetupToken("");
    setZkidSetupRecoverable(false);
    setZkidSetupStatus("idle");
    setApprovalChallengeId("");
    setApprovalStatus("idle");

    if (!emailOrUsername.trim()) {
      setFieldErrors({ emailOrUsername: "Email or username is required." });
      setError("Please fix the highlighted field.");
      return;
    }

    if (!password) {
      setFieldErrors({ password: "Password is required." });
      setError("Please fix the highlighted field.");
      return;
    }

    setIsLoading(true);

    try {
      // IMPORTANT: login() must store tokens + user inside the store (and localStorage)
      await login(emailOrUsername, password);

      router.push(nextPath);
     } catch (err) {
      if (err instanceof ApiError) {
        if (Array.isArray(err.body?.errors) && err.body.errors.length > 0) {
          const nextErrors: Partial<Record<LoginField, string>> = {};
          for (const issue of err.body.errors) {
            const rawField = String(issue?.field || "").replace(/^body\./, "");
            const message = String(issue?.message || "Invalid value");
            if (rawField === "emailOrUsername" || rawField === "email" || rawField === "username") {
              nextErrors.emailOrUsername = message;
            } else if (rawField === "password") {
              nextErrors.password = message;
            }
          }
          setFieldErrors(nextErrors);
          setError("Please review the highlighted fields.");
        } else if (err.status === 403 && (err.body?.code === "ZKID_SETUP_REQUIRED" || err.message.includes("biometric setup"))) {
          setZkidSetupToken(err.body?.details?.zkidSetupToken || "");
          setZkidSetupRecoverable(true);
          setDebugVerificationUrl("");
          setResendError("");
          setResendStatus("idle");
          setError(err.message);
        } else if (err.status === 403 && err.body?.code === "LOGIN_APPROVAL_REQUIRED") {
          const challengeId = String(err.body?.details?.challengeId || "");
          setApprovalChallengeId(challengeId);
          setApprovalStatus(challengeId ? "pending" : "error");
          setError(challengeId ? "Approval sent to your active device. Permit the new sign-in there to continue." : err.message);
        } else if (err.status === 403 && err.body?.code === "EMAIL_NOT_VERIFIED") {
          setUnverifiedEmail(emailOrUsername);
          setDebugVerificationUrl("");
          setResendError("");
          setResendStatus("idle");
          setError(err.message);
        } else {
          setError(err.message);
        }
      } else {
        setError(err instanceof Error ? err.message : 'An unexpected error occurred');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!approvalChallengeId || approvalStatus !== "pending") return;
    let cancelled = false;
    const interval = window.setInterval(async () => {
      try {
        const status = await authApi.loginApprovalStatus(approvalChallengeId);
        const nextStatus = String(status.data.status || "").toUpperCase();
        if (nextStatus === "APPROVED") {
          window.clearInterval(interval);
          const consumed = await authApi.consumeLoginApproval(approvalChallengeId);
          if (cancelled) return;
          acceptAuthPayload(consumed.data);
          setApprovalStatus("approved");
          router.push(nextPath);
        } else if (nextStatus === "REJECTED") {
          window.clearInterval(interval);
          if (!cancelled) {
            setApprovalStatus("rejected");
            setError("The active device rejected this sign-in.");
          }
        } else if (nextStatus === "EXPIRED") {
          window.clearInterval(interval);
          if (!cancelled) {
            setApprovalStatus("expired");
            setError("The sign-in approval expired. Try signing in again.");
          }
        }
      } catch (pollError) {
        window.clearInterval(interval);
        if (!cancelled) {
          setApprovalStatus("error");
          setError(pollError instanceof Error ? pollError.message : "Unable to check sign-in approval.");
        }
      }
    }, 2500);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [acceptAuthPayload, approvalChallengeId, approvalStatus, nextPath, router]);
  return (
    <div className="h-[100dvh] overflow-y-auto px-0 py-4 sm:px-4 sm:py-6 scrollbar-hide">
    <Card className="w-screen max-w-none rounded-none border-x-0 p-5 sm:w-full sm:max-w-xl sm:rounded-xl sm:border sm:p-8 sm:mx-auto">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-foreground mb-2">Sign in to Iswi-Linc</h1>
        <p className="text-muted-foreground">Your voice. Your data. Your platform.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive text-sm">
            <p>{error}</p>
            {approvalStatus === "pending" ? (
              <p className="mt-2 text-xs text-destructive/80">Waiting for approval from the signed-in device...</p>
            ) : null}
            {Object.entries(fieldErrors).filter(([, msg]) => Boolean(msg)).length > 0 && (
              <ul className="mt-2 list-disc pl-5 space-y-1">
                {Object.entries(fieldErrors)
                  .filter(([, msg]) => Boolean(msg))
                  .map(([field, msg]) => (
                    <li key={field}>
                      <strong>{field}:</strong> {msg}
                    </li>
                  ))}
              </ul>
            )}
            {zkidSetupRecoverable ? (
              <div className="mt-3 space-y-2">
                <Button
                  type="button"
                  size="sm"
                  isLoading={zkidSetupStatus === "working"}
                  disabled={zkidSetupStatus === "done"}
                  onClick={async () => {
                    setZkidSetupStatus("working");
                    setResendError("");
                    try {
                      let setupToken = zkidSetupToken;
                      if (!setupToken) {
                        const response = await authApi.zkidSetupToken(emailOrUsername, password);
                        setupToken = response.data.zkidSetupToken || "";
                        setZkidSetupToken(setupToken);
                      }
                      if (!setupToken) throw new Error("Unable to start biometric setup for this account.");
                      await completeZkidEnrollment(setupToken);
                      setZkidSetupStatus("done");
                      setError("Biometric setup is complete. Signing you in...");
                      await login(emailOrUsername, password);
                      router.push(nextPath);
                    } catch (setupErr) {
                      setZkidSetupStatus("error");
                      setResendError(setupErr instanceof Error ? setupErr.message : "Unable to complete biometric setup.");
                    }
                  }}
                >
                  Set up biometrics
                </Button>
                <p className="text-xs text-destructive/80">
                  This account is already email verified. Complete biometric setup on this device to sign in.
                </p>
              </div>
            ) : null}
            {unverifiedEmail && (
              <button
                type="button"
                className="mt-3 text-sm underline text-destructive hover:text-destructive/80"
                disabled={resendStatus !== 'idle'}
                onClick={async () => {
                  setResendStatus('sending');
                  setResendError('');
                  setDebugVerificationUrl('');
                  try {
                    const response = await authApi.resendVerification(unverifiedEmail);
                    setDebugVerificationUrl(response.data?.verificationUrl ?? '');
                    setResendStatus('sent');
                  } catch (resendErr) {
                    setResendError(resendErr instanceof ApiError ? resendErr.message : 'Unable to resend right now.');
                    setResendStatus('idle');
                  }
                }}
              >
                {resendStatus === 'sending' ? 'Sending…' : resendStatus === 'sent' ? '✓ Verification email sent — check your inbox' : 'Resend verification email'}
              </button>
            )}
            {resendError ? (
              <p className="mt-2 text-sm text-destructive">{resendError}</p>
            ) : null}
            {debugVerificationUrl ? (
              <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-left text-sm">
                <p className="font-medium text-amber-600 dark:text-amber-300">Staging verification link</p>
                <p className="mt-1 break-all text-muted-foreground">{debugVerificationUrl}</p>
                <Link href={debugVerificationUrl} className="mt-2 inline-flex text-primary underline underline-offset-2">
                  Open verification link
                </Link>
              </div>
            ) : null}
          </div>
        )}

        <Input
          label="Email or Username"
          type="text"
          placeholder="you@example.com or username"
          value={emailOrUsername}
          onChange={(e) => {
            setEmailOrUsername(e.target.value);
            setFieldErrors((prev) => ({ ...prev, emailOrUsername: undefined }));
          }}
          icon={<Mail className="w-5 h-5" />}
          error={fieldErrors.emailOrUsername}
          required
        />

        <div className="relative">
          <Input
            label="Password"
            type={showPassword ? "text" : "password"}
            placeholder="••••••••"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setFieldErrors((prev) => ({ ...prev, password: undefined }));
            }}
            icon={<Lock className="w-5 h-5" />}
            error={fieldErrors.password}
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className={clsx(
              "absolute right-4 top-[38px] hover:text-foreground",
              fieldErrors.password ? "text-destructive" : "text-muted-foreground"
            )}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </button>
        </div>

        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="w-4 h-4 rounded border-border bg-input text-primary focus:ring-primary"
            />
            <span className="text-sm text-muted-foreground">Remember me</span>
          </label>

          <Link href="/auth/forgot-password" className="text-sm text-primary hover:text-primary/80">
            Forgot password?
          </Link>
        </div>

        <Button type="submit" className="w-full gap-2" size="lg" isLoading={isLoading}>
          Sign in
          {!isLoading && <ChevronRight className="w-4 h-4" />}
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs text-muted-foreground">Or sign in with</span>
        <div className="flex-1 h-px bg-border" />
      </div>

      <div className="space-y-2">
        <Button
          variant="outline"
          className="w-full"
          disabled={isLoading}
          onClick={() => { window.location.href = `${getOAuthBase()}/google`; }}
        >
          Sign in with Google
        </Button>
        <Button
          variant="outline"
          className="w-full"
          disabled={isLoading}
          onClick={() => { window.location.href = `${getOAuthBase()}/github`; }}
        >
          Sign in with GitHub
        </Button>
      </div>

      <div className="mt-6 text-center">
        <p className="text-muted-foreground">
          Don&apos;t have an account?{" "}
          <Link href="/auth/register" className="text-primary hover:text-primary/80 font-medium">
            Sign up
          </Link>
        </p>
      </div>

    </Card>
    </div>
  );
}
