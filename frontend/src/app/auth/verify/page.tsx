"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, Button } from "@/components/ui";
import { useAuthStore } from "@/store/auth";

export default function VerifyEmailPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [emailParam, setEmailParam] = useState<string>("");
  const [sent, setSent] = useState(false);

  const verifyEmail = useAuthStore((s) => s.verifyEmail);

  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState<string>("");
  const [email, setEmail] = useState<string>(emailParam);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    setToken(params.get("token"));
    setEmailParam(params.get("email") ?? "");
    setSent(params.get("sent") === "1");
  }, []);

  useEffect(() => {
    if (!token) return;

    let active = true;
    setStatus("loading");
    verifyEmail(token)
      .then((user) => {
        if (!active) return;
        setEmail(user.email || emailParam);
        setStatus("success");
        setMessage("Your account has been created.");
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
            <h1 className="text-2xl font-bold text-foreground mb-2">Account created</h1>
            <p className="text-muted-foreground mb-6">{message}</p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button
                type="button"
                onClick={() => router.push("/feed")}
              >
                Go to Feed
              </Button>
              <Link href={`/auth/login?email=${encodeURIComponent(email)}`}>
                <Button type="button" variant="secondary">
                  Continue to Login
                </Button>
              </Link>
            </div>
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
            <Link href="/auth/login">
              <Button type="button">Go to Login</Button>
            </Link>
          </>
        )}
      </Card>
    </div>
  );
}
