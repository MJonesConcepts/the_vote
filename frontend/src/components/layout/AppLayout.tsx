"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LeftSidebar } from "./LeftSidebar";
import { RightSidebar } from "./RightSidebar";
import { useAuthStore } from "@/store/auth";
import { notifications, users, type UserProfile } from "@/lib/api";
import { Button } from "@/components/ui";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar } from "@/components/ui/avatar";
import { MoreHorizontal, Search, Plus, X } from "lucide-react";

interface AppLayoutProps {
  children: React.ReactNode;
  showRightSidebar?: boolean;
}

   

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
  const isTheFloorPage = pathname.startsWith("/the-floor");
  const isHomeFeedPage = pathname === "/" || pathname === "/feed";
  const usesFeedLikeScrollBehavior = !isMemosPage && !isTheFloorPage;
  
  const { user, isAuthenticated } = useAuthStore();
  const [activeNav, setActiveNav] = useState("home");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);
  const [guestDismissed, setGuestDismissed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [hideMobileHeader, setHideMobileHeader] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const lastMobileScrollTopRef = useRef(0);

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
    else if (pathname.startsWith("/the-floor")) setActiveNav("the_floor");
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

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!usesFeedLikeScrollBehavior) {
      setHideMobileHeader(false);
      window.dispatchEvent(
        new CustomEvent("feed-mobile-scroll", { detail: { hideHeader: false } })
      );
      return;
    }

    const onFeedScroll = (event: Event) => {
      const customEvent = event as CustomEvent<{ hideHeader?: boolean }>;
      setHideMobileHeader(Boolean(customEvent.detail?.hideHeader));
    };

    const onAnyScroll = (event: Event) => {
      if (isHomeFeedPage) return;
      const target = event.target as HTMLElement | null;
      if (!target || typeof target.scrollTop !== "number") return;
      if (target.scrollHeight <= target.clientHeight) return;

      const currentTop = target.scrollTop;
      const previousTop = lastMobileScrollTopRef.current;
      const delta = currentTop - previousTop;
      if (Math.abs(delta) < 6) return;

      // Avoid header hide/show oscillation near the bottom where height changes can clamp scrollTop.
      const maxTop = target.scrollHeight - target.clientHeight;
      const nearBottom = maxTop > 0 && currentTop >= maxTop - 16;
      if (nearBottom) {
        lastMobileScrollTopRef.current = currentTop;
        return;
      }

      const shouldHide = currentTop > 8 && delta > 0;
      setHideMobileHeader(shouldHide);
      window.dispatchEvent(
        new CustomEvent("feed-mobile-scroll", { detail: { hideHeader: shouldHide } })
      );
      lastMobileScrollTopRef.current = currentTop;
    };

    lastMobileScrollTopRef.current = 0;
    window.addEventListener("feed-mobile-scroll", onFeedScroll as EventListener);
    document.addEventListener("scroll", onAnyScroll, true);
    return () => {
      window.removeEventListener("feed-mobile-scroll", onFeedScroll as EventListener);
      document.removeEventListener("scroll", onAnyScroll, true);
      setHideMobileHeader(false);
      window.dispatchEvent(
        new CustomEvent("feed-mobile-scroll", { detail: { hideHeader: false } })
      );
      lastMobileScrollTopRef.current = 0;
    };
  }, [isHomeFeedPage, usesFeedLikeScrollBehavior]);

  useEffect(() => {
    let cancelled = false;

    if (!isAuthenticated) {
      setUnreadNotifications(0);
      return;
    }

    const loadUnreadNotifications = async () => {
      try {
        const response = await notifications.getFeed(1, 100);
        const unread = (response.data || []).reduce(
          (sum, notification) => sum + (notification.isRead ? 0 : 1),
          0
        );
        if (!cancelled) setUnreadNotifications(unread);
      } catch {
        if (!cancelled) setUnreadNotifications(0);
      }
    };

    loadUnreadNotifications();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, pathname]);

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

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden">
      <header
        className={`lg:hidden overflow-hidden bg-card/95 backdrop-blur transition-all duration-300 ease-out ${
          usesFeedLikeScrollBehavior && hideMobileHeader && !mobileNavOpen
            ? 'max-h-0 opacity-0 -translate-y-2 border-b-0 pointer-events-none'
            : 'max-h-28 opacity-100 translate-y-0 border-b border-border/80'
        }`}
      >
        <div className="h-14 px-3 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="h-9 w-9 rounded-full border border-border/80 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
            <Link href="/feed" className="flex items-center gap-2 font-bold text-primary text-lg leading-none truncate">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/icon_tv_logo_32x32.png" alt="The Vote logo" className="w-6 h-6 shrink-0" />
              <span>The Vote</span>
            </Link>
          </div>
          <div className="flex items-center gap-1">
            <Link
              href="/ballot-box"
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors"
              aria-label="Ballot Box"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={activeNav === "ballot_box" ? "/nav/vote_a.png" : "/nav/vote_i.png"} alt="Ballot Box" className="w-5 h-5" />
            </Link>
            <Link
              href="/memos"
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors"
              aria-label="Memos"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/nav/messaging_a.png" alt="Memos" className="w-5 h-5" />
            </Link>
            <Link
              href="/search"
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors"
              aria-label="Search"
            >
              <Search className="w-5 h-5" />
            </Link>
            <Link
              href="/create"
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors"
              aria-label="Create"
            >
              <Plus className="w-5 h-5" />
            </Link>
          </div>
        </div>
        <div className="h-12 px-3 border-t border-border/70 flex items-center justify-between">
          <Link href="/feed" className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors" aria-label="Home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={activeNav === "home" ? "/nav/home_a.png" : "/nav/home_i.png"} alt="Home" className="w-5 h-5" />
          </Link>
          <Link href="/the-floor" className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors" aria-label="The Floor">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={activeNav === "the_floor" ? "/nav/video_a.png" : "/nav/video_i.png"} alt="The Floor" className="w-5 h-5" />
          </Link>
          <Link href="/feed/explore" className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors" aria-label="Explore">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={activeNav === "explore" ? "/nav/trend_a.png" : "/nav/trend_i.png"} alt="Explore" className="w-5 h-5" />
          </Link>
          <Link href="/associates" className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors" aria-label="Associates">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={activeNav === "associates" ? "/nav/associates_a.png" : "/nav/associates_i.png"} alt="Associates" className="w-5 h-5" />
          </Link>
            <Link href="/notifications" className="relative h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors" aria-label="Notifications">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={activeNav === "notifications" ? "/nav/notifications_a.png" : "/nav/notifications_i.png"} alt="Notifications" className="w-5 h-5" />
              {unreadNotifications > 0 ? (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] leading-4 font-semibold text-center">
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </span>
              ) : null}
            </Link>
          <Link href="/settings" className="rounded-full hover:ring-2 hover:ring-primary/40 transition-all" aria-label="Settings">
            <Avatar src={user?.avatar || ""} name={user?.displayName || "User"} size="sm" />
          </Link>
        </div>
      </header>
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <button
            type="button"
            aria-label="Close navigation overlay"
            className="absolute inset-0 bg-black/45"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="absolute left-0 top-0 h-full w-[84%] max-w-[320px] bg-card border-r border-border shadow-2xl p-4 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <p className="flex items-center gap-2 text-lg font-bold text-primary">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/icon_tv_logo_32x32.png" alt="The Vote logo" className="w-6 h-6 shrink-0" />
                <span>The Vote</span>
              </p>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="h-9 w-9 rounded-full border border-border/80 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-1">
              {[
                { href: "/feed", label: "Home" },
                { href: "/feed/explore", label: "Explore" },
                { href: "/the-floor", label: "The Floor" },
                { href: "/ballot-box", label: "Ballot Box" },
                { href: "/memos", label: "Memos" },
                { href: "/notifications", label: "Notifications" },
                { href: "/associates", label: "Associates" },
                { href: "/search", label: "Search" },
                { href: "/create", label: "Create" },
                { href: "/settings", label: "Settings" },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="block rounded-xl px-3 py-2 text-sm font-medium text-foreground hover:bg-muted/70 transition-colors"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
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
      <main
        className={`flex-1 flex justify-center px-3 lg:px-4 min-h-0 ${
          isHomeFeedPage ? 'pt-0 pb-2 lg:py-2' : 'py-2'
        }`}
      >
        <div className="flex gap-1.5 h-full w-full max-w-[1400px]">
          <LeftSidebar
            user={currentUser}
            activeNav={activeNav}
            onNavChange={setActiveNav}
            unreadNotifications={unreadNotifications}
          />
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
