"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LeftSidebar } from "./LeftSidebar";
import { RightSidebar } from "./RightSidebar";
import { useAuthStore } from "@/store/auth";
import { users, type UserProfile } from "@/lib/api";
import { Button } from "@/components/ui";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface AppLayoutProps {
  children: React.ReactNode;
  showRightSidebar?: boolean;
}

   

let didInitAuth = false;

type ProfileCounts = UserProfile & {
  primersCount?: number;
  primerCount?: number;
  draftsCount?: number;
  draftCount?: number;
};

export default function AppLayout({ children, showRightSidebar = true }: AppLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isMemosPage = pathname.startsWith("/memos");
  
  const { user, isLoading, checkAuth, isAuthenticated } = useAuthStore();
  const [activeNav, setActiveNav] = useState("home");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);
  const [guestDismissed, setGuestDismissed] = useState(false);

  // Check auth on mount
  useEffect(() => {
  if (didInitAuth) return;
  didInitAuth = true;
  checkAuth();
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

  // Fetch profile counts once we have a user id
  useEffect(() => {
  if (!user?.id || profile?.id === user.id) return;

  let cancelled = false;

  users
    .getById(user.id)
    .then((res) => {
      if (!cancelled) setProfile(res.data);
    })
    .catch(() => {
      if (!cancelled) setProfile(null);
    });

  return () => {
    cancelled = true;
  };
}, [user?.id, profile?.id]);


  // Update active nav based on pathname
  useEffect(() => {
    if (pathname.startsWith("/feed/explore")) setActiveNav("explore");
    else if (pathname.startsWith("/feed")) setActiveNav("home");
    else if (pathname.startsWith("/ballot-box") || pathname.startsWith("/ballot_box"))
    setActiveNav("ballot_box");
    else if (pathname.startsWith("/search")) setActiveNav("search");
    else if (pathname.startsWith("/primers")) setActiveNav("primers");
    else if (pathname.startsWith("/drafts")) setActiveNav("drafts");
    else if (pathname.startsWith("/propositions")) setActiveNav("propositions");
    else if (pathname.startsWith("/memos")) setActiveNav("memos");
    else if (pathname.startsWith("/notifications")) setActiveNav("notifications");
    else if (pathname.startsWith("/profile")) setActiveNav("profile");
    else if (pathname.startsWith("/settings")) setActiveNav("settings");
    else if (pathname.startsWith("/create")) setActiveNav("create");
    else if (pathname.startsWith("/posts")) setActiveNav("home");
  }, [pathname]);

  useEffect(() => {
    if (isAuthenticated || guestDismissed) {
      setShowGuestPrompt(false);
      return;
    }
    if (pathname.startsWith("/auth")) return;
    const timer = setTimeout(() => setShowGuestPrompt(true), 35000);
    return () => clearTimeout(timer);
  }, [isAuthenticated, guestDismissed, pathname]);

  const handleGuestLogin = () => {
    setShowGuestPrompt(false);
    router.push("/auth/login");
  };

  const handleGuestSignup = () => {
    setShowGuestPrompt(false);
    router.push("/auth/register");
  };

  const handleGuestContinue = () => {
    setShowGuestPrompt(false);
    setGuestDismissed(true);
  };

  // ✅ tolerate backend field naming differences
  const profileCounts = profile as ProfileCounts | null;
  const primersCount =
    profileCounts?.primersCount ??
    profileCounts?.primerCount ??
    0;
  const draftsCount =
    profileCounts?.draftsCount ??
    profileCounts?.draftCount ??
    0;
  const totalDraftsCount = draftsCount + primersCount;

  const currentUser = {
    id: user?.id || "guest",
    name: user?.displayName || "Guest User",
    username: user?.username ? `@${user.username}` : "@guest",
    avatar: user?.avatar || "",
    followers: profile?.followersCount ?? 0,
    following: profile?.followingCount ?? 0,
    posts: profile?.postsCount ?? 0,
    primers: primersCount,
    drafts: totalDraftsCount,
    propositions: profile?.propositionsCount ?? 0,
    votes: profile?.votesCount ?? 0,
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/tv_logo.png" alt="The Vote" className="w-25 animate-pulse" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden">
      <Dialog open={showGuestPrompt} onOpenChange={(open) => setShowGuestPrompt(open)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Join The Vote</DialogTitle>
            <DialogDescription>
              Create an account to follow, comment, vote, and connect. Or keep browsing as a guest.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2 pt-2">
            <Button onClick={handleGuestLogin}>Sign in</Button>
            <Button variant="secondary" onClick={handleGuestSignup}>
              Sign up
            </Button>
            <Button variant="ghost" onClick={handleGuestContinue}>
              Continue browsing as guest
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <main className="flex-1 flex justify-center px-4 py-2 min-h-0">
        <div className="flex gap-1.5 h-full w-full max-w-[1400px]">
          <LeftSidebar user={currentUser} activeNav={activeNav} onNavChange={setActiveNav} />
          <div className="hidden lg:flex w-[3px] items-stretch gap-px">
            <div className="w-px bg-gradient-to-b from-emerald-400/55 via-emerald-500/25 to-transparent rounded-full" />
            <div className="w-px bg-gradient-to-b from-emerald-400/35 via-emerald-500/15 to-transparent rounded-full" />
          </div>
          <div
            className={`flex flex-col min-h-0 min-w-0 ${
              isMemosPage ? "flex-1 w-full max-w-none" : "flex-none w-full max-w-3xl"
            }`}
          >
            {children}
          </div>
          {showRightSidebar && (
            <>
              <div className="hidden xl:flex w-[3px] items-stretch gap-px">
                <div className="w-px bg-gradient-to-b from-emerald-400/55 via-emerald-500/25 to-transparent rounded-full" />
                <div className="w-px bg-gradient-to-b from-emerald-400/35 via-emerald-500/15 to-transparent rounded-full" />
              </div>
              <RightSidebar />
            </>
          )}
        </div>
      </main>
    </div>
  );
}
