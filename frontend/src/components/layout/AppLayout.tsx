"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { LeftSidebar } from "./LeftSidebar";
import { RightSidebar } from "./RightSidebar";
import { useAuthStore } from "@/store/auth";
import { users, type UserProfile } from "@/lib/api";

interface AppLayoutProps {
  children: React.ReactNode;
  showRightSidebar?: boolean;
}

export default function AppLayout({ children, showRightSidebar = true }: AppLayoutProps) {
  const pathname = usePathname();
  const { user, isLoading, checkAuth } = useAuthStore();

  const [activeNav, setActiveNav] = useState("home");
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Check auth on mount
  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  // Fetch profile counts once we have a user id
  useEffect(() => {
    if (!user?.id) {
      setProfile(null);
      return;
    }

    let cancelled = false;

    users.getById(user.id)
      .then((res) => {
        if (!cancelled) setProfile(res.data);
      })
      .catch(() => {
        if (!cancelled) setProfile(null);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Update active nav based on pathname
  useEffect(() => {
    if (pathname.startsWith("/feed/explore")) setActiveNav("explore");
    else if (pathname.startsWith("/feed")) setActiveNav("home");
    else if (pathname.startsWith("/ballot-box")) setActiveNav("ballot-box");
    else if (pathname.startsWith("/search")) setActiveNav("search");
    else if (pathname.startsWith("/primers")) setActiveNav("primers");
    else if (pathname.startsWith("/propositions")) setActiveNav("propositions");
    else if (pathname.startsWith("/messages")) setActiveNav("messages");
    else if (pathname.startsWith("/notifications")) setActiveNav("notifications");
    else if (pathname.startsWith("/profile")) setActiveNav("profile");
    else if (pathname.startsWith("/settings")) setActiveNav("settings");
    else if (pathname.startsWith("/create")) setActiveNav("create");
    else if (pathname.startsWith("/posts")) setActiveNav("home");
  }, [pathname]);

  const currentUser = {
    id: user?.id || "guest",
    name: user?.displayName || "Guest User",
    username: user?.username ? `@${user.username}` : "@guest",
    avatar: user?.avatar || "",
    followers: profile?.followersCount ?? 0,
    following: profile?.followingCount ?? 0,
    posts: profile?.postsCount ?? 0,
    propositions: profile?.propositionsCount ?? 0,
    votes: profile?.votesCount ?? 0,
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-primary/80 animate-pulse" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden">
      <main className="flex-1 flex justify-center px-4 py-2 min-h-0">
        <div className="flex gap-4 h-full w-full max-w-[1400px]">
          <LeftSidebar user={currentUser} activeNav={activeNav} onNavChange={setActiveNav} />
          <div className="flex-1 flex flex-col min-h-0 min-w-0">{children}</div>
          {showRightSidebar && <RightSidebar />}
        </div>
      </main>
    </div>
  );
}
