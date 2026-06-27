"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LeftSidebar } from "./LeftSidebar";
import { RightSidebar } from "./RightSidebar";
import { useAuthStore } from "@/store/auth";
import { notifications, users, type UserProfile } from "@/lib/api";
import { Button } from "@/components/ui";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import { useAppTheme } from "@/lib/appTheme";
import { NOTIFICATION_COUNT_EVENT, type NotificationCountDetail } from "@/lib/notificationEvents";
import { LogIn, Moon, MoreHorizontal, Plus, PlusCircle, Search, Sun, X } from "lucide-react";

interface AppLayoutProps {
  children: React.ReactNode;
  showRightSidebar?: boolean;
}

const NOTIFICATION_PROMPT_DECISION_KEY = "iswi_notification_prompt_decision";
const NOTIFICATION_PROMPT_REMIND_AT_KEY = "iswi_notification_prompt_remind_at";
const NOTIFICATION_PROMPT_FORCE_KEY = "iswi_notification_prompt_force";
const REMIND_LATER_MS = 3 * 24 * 60 * 60 * 1000;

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
  
  const { user, isAuthenticated, logout } = useAuthStore();
  const { theme, toggle } = useAppTheme();
  const isDark = theme === "dark";
  const brandIconSrc = isDark ? "/share/iswi-linc_logo_drk.png" : "/share/iswi-linc_logo.png";
  const mobileBrandIconSrc = isDark ? "/share/iswi-linc_icon_drk.png" : "/share/iswi-linc_icon.png";
  const [activeNav, setActiveNav] = useState("home");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);
  const [guestDismissed, setGuestDismissed] = useState(false);
  const [showNotificationPrompt, setShowNotificationPrompt] = useState(false);
  const [isNotificationPromptBusy, setIsNotificationPromptBusy] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [hideMobileHeader, setHideMobileHeader] = useState(false);
  const [useMobileTitleIcon, setUseMobileTitleIcon] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const lastMobileScrollTopRef = useRef(0);
  const mobileHeaderHandleStartYRef = useRef<number | null>(null);
  const mobileTitleContainerRef = useRef<HTMLDivElement | null>(null);
  const mobileTitleMeasureRef = useRef<HTMLSpanElement | null>(null);

  // Fetch profile counts once we have a user id
  useEffect(() => {
  if (!user?.id) {
    setProfile(null);
    return;
  }

  setProfile((current) => (current?.id === user.id ? current : null));
  if (profile?.id === user.id) return;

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
    else if (pathname.startsWith("/iswi-linc")) setActiveNav("iswi_linc");
    else if (pathname.startsWith("/transparency")) setActiveNav("transparency");
    else if (pathname.startsWith("/profile")) setActiveNav("profile");
    else if (pathname.startsWith("/admin-dash")) setActiveNav("admin_dash");
    else if (pathname.startsWith("/settings")) setActiveNav("settings");
    else if (pathname.startsWith("/communities")) setActiveNav("communities");
    else if (pathname.startsWith("/create")) setActiveNav("create");
    else if (pathname.startsWith("/associates")) setActiveNav("associates");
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
    if (!isAuthenticated) {
      setShowNotificationPrompt(false);
      return;
    }
    if (typeof window === "undefined" || !("Notification" in window)) {
      return;
    }

    const browserPermission = Notification.permission;
    if (browserPermission === "granted") {
      window.localStorage.setItem(NOTIFICATION_PROMPT_DECISION_KEY, "granted");
      setShowNotificationPrompt(false);
      return;
    }
    if (browserPermission === "denied") {
      window.localStorage.setItem(NOTIFICATION_PROMPT_DECISION_KEY, "denied");
      setShowNotificationPrompt(false);
      return;
    }

    const forcePrompt = window.localStorage.getItem(NOTIFICATION_PROMPT_FORCE_KEY) === "1";
    const decision = window.localStorage.getItem(NOTIFICATION_PROMPT_DECISION_KEY) || "";
    if (decision === "denied" || decision === "granted") {
      setShowNotificationPrompt(false);
      return;
    }

    const remindAtRaw = window.localStorage.getItem(NOTIFICATION_PROMPT_REMIND_AT_KEY) || "";
    const remindAt = Number(remindAtRaw || "0");
    const now = Date.now();
    if (!forcePrompt && Number.isFinite(remindAt) && remindAt > now) {
      setShowNotificationPrompt(false);
      return;
    }

    if (forcePrompt) {
      window.localStorage.removeItem(NOTIFICATION_PROMPT_FORCE_KEY);
    }
    setShowNotificationPrompt(true);
  }, [isAuthenticated, pathname]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    setHideMobileHeader(false);
    lastMobileScrollTopRef.current = 0;
  }, [pathname, usesFeedLikeScrollBehavior]);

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

  useEffect(() => {
    const onCountChange = (event: Event) => {
      const detail = (event as CustomEvent<NotificationCountDetail>).detail ?? {};
      if (typeof detail.count === "number") {
        setUnreadNotifications(Math.max(0, detail.count));
        return;
      }
      if (typeof detail.delta === "number") {
        setUnreadNotifications((prev) => Math.max(0, prev + detail.delta!));
      }
    };

    window.addEventListener(NOTIFICATION_COUNT_EVENT, onCountChange as EventListener);
    return () => window.removeEventListener(NOTIFICATION_COUNT_EVENT, onCountChange as EventListener);
  }, []);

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

  const handleNotificationGrant = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setShowNotificationPrompt(false);
      return;
    }
    setIsNotificationPromptBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        window.localStorage.setItem(NOTIFICATION_PROMPT_DECISION_KEY, "granted");
        window.localStorage.removeItem(NOTIFICATION_PROMPT_REMIND_AT_KEY);
        setShowNotificationPrompt(false);
        return;
      }
      if (permission === "denied") {
        window.localStorage.setItem(NOTIFICATION_PROMPT_DECISION_KEY, "denied");
        window.localStorage.removeItem(NOTIFICATION_PROMPT_REMIND_AT_KEY);
        setShowNotificationPrompt(false);
        return;
      }
      window.localStorage.setItem(
        NOTIFICATION_PROMPT_REMIND_AT_KEY,
        String(Date.now() + REMIND_LATER_MS)
      );
      setShowNotificationPrompt(false);
    } catch {
      window.localStorage.setItem(
        NOTIFICATION_PROMPT_REMIND_AT_KEY,
        String(Date.now() + REMIND_LATER_MS)
      );
      setShowNotificationPrompt(false);
    } finally {
      setIsNotificationPromptBusy(false);
    }
  };

  const handleNotificationDeny = () => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(NOTIFICATION_PROMPT_DECISION_KEY, "denied");
      window.localStorage.removeItem(NOTIFICATION_PROMPT_REMIND_AT_KEY);
    }
    setShowNotificationPrompt(false);
  };

  const handleNotificationRemindLater = () => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        NOTIFICATION_PROMPT_REMIND_AT_KEY,
        String(Date.now() + REMIND_LATER_MS)
      );
    }
    setShowNotificationPrompt(false);
  };

  // Tolerate backend field naming differences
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

  const navIcons: Record<string, { active: string; inactive: string; darkActive?: string; darkInactive?: string }> = {
    home: { inactive: "/nav/home_i.png", active: "/nav/home_a.png", darkInactive: "/nav/home_iw.png" },
    propositions: { inactive: "/nav/props_i.png", active: "/nav/props_a.png", darkActive: "/nav/props_a_drk.png", darkInactive: "/nav/props_iw.png" },
    primers: { inactive: "/nav/primers_i.png", active: "/nav/primers_a.png", darkActive: "/nav/primers_a_drk.png", darkInactive: "/nav/primers_iw.png" },
    drafts: { inactive: "/nav/primers_i.png", active: "/nav/primers_a.png", darkActive: "/nav/primers_a_drk.png", darkInactive: "/nav/primers_iw.png" },
    explore: { inactive: "/nav/trend_i.png", active: "/nav/trend_a.png", darkInactive: "/nav/trend_iw.png" },
    the_floor: { inactive: "/nav/main_floor_i.png", active: "/nav/main_floor_a.png", darkActive: "/nav/main_floor_a_drk.png", darkInactive: "/nav/main_floor_iw.png" },
    ballot_box: { inactive: "/nav/vote_i.png", active: "/nav/vote_a.png", darkActive: "/nav/vote_iw.png", darkInactive: "/nav/vote_iw.png" },
    associates: { inactive: "/nav/associates_i.png", active: "/nav/associates_a.png", darkActive: "/nav/associates_a_drk.png", darkInactive: "/nav/associates_iw.png" },
    settings: { inactive: "/nav/settings_i.png", active: "/nav/settings_a.png", darkInactive: "/nav/settings_iw.png" },
    memos: { inactive: "/nav/messaging_i.png", active: "/nav/messaging_a.png", darkActive: "/nav/messaging_a_drk.png", darkInactive: "/nav/messaging_iw.png" },
    communities: { inactive: "/nav/communities_i.png", active: "/nav/communities_a.png", darkInactive: "/nav/communities_iw.png" },
    notifications: { inactive: "/nav/notifications_i.png", active: "/nav/notifications_a.png", darkActive: "/nav/notifications_a_drk.png", darkInactive: "/nav/notifications_iw.png" },
    iswi_linc: { inactive: "/nav/blockchain_i.png", active: "/nav/blockchain_a.png", darkInactive: "/nav/blockchain_iw.png" },
    transparency: { inactive: "/nav/t&c_i.png", active: "/nav/t&c_a.png", darkActive: "/nav/t&c_a_drk.png", darkInactive: "/nav/t&c_iw.png" },
    activity_map: { inactive: "/nav/ram_i.png", active: "/nav/ram_a.png", darkActive: "/nav/ram_a_drk.png", darkInactive: "/nav/ram_iw.png" },
    admin_dash: { inactive: "/nav/admin_i.png", active: "/nav/admin_a.png", darkActive: "/nav/admin_a_drk.png", darkInactive: "/nav/admin_i.png" },
  };

  const navItems = [
    { id: "home", label: "Home", href: "/feed" },
    { id: "explore", label: "Explore", href: "/feed/explore" },
    { id: "drafts", label: "Drafts", href: "/drafts" },
    { id: "propositions", label: "Propositions", href: "/propositions" },
    { id: "ballot_box", label: "Ballot Box", href: "/ballot-box" },
    { id: "the_floor", label: "The Floor", href: "/the-floor" },
    { id: "memos", label: "Memos", href: "/memos" },
    { id: "associates", label: "Associates", href: "/associates" },
    { id: "communities", label: "Communities", href: "/communities" },
    { id: "notifications", label: "Notifications", href: "/notifications" },
    { id: "primers", label: "Primers", href: "/primers" },
    { id: "iswi_linc", label: "The Chain", href: "/iswi-linc" },
    { id: "transparency", label: "Current Policies", href: "/transparency" },
    { id: "activity_map", label: "Activity Map", href: "https://map.iswi.co.za", external: true },
    ...(user?.role === "SUPERUSER" ? [{ id: "admin_dash", label: "Dash", href: "/admin-dash" }] : []),
    { id: "settings", label: "Settings", href: "/settings" },
  ];

  const navIconSrc = (id: string, isActive: boolean): string | null => {
    const iconSet = navIcons[id];
    if (!iconSet) return null;
    if (isActive) return isDark ? iconSet.darkActive ?? iconSet.active : iconSet.active;
    return isDark ? iconSet.darkInactive ?? iconSet.inactive : iconSet.inactive;
  };

  const activeMobileNavItem =
    navItems.find((item) => item.id === activeNav) ??
    navItems.find((item) => item.id === "home");
  const activeMobileTitle =
    activeMobileNavItem?.id === "transparency"
      ? "T&C"
      : activeMobileNavItem?.label ?? "Home";
  const activeMobileIconSrc = activeMobileNavItem
    ? navIconSrc(activeMobileNavItem.id, true)
    : null;

  useLayoutEffect(() => {
    const container = mobileTitleContainerRef.current;
    const measureNode = mobileTitleMeasureRef.current;
    if (!container || !measureNode) {
      setUseMobileTitleIcon(false);
      return;
    }

    const measure = () => {
      const nextUseIcon = measureNode.scrollWidth > container.clientWidth;
      setUseMobileTitleIcon((current) => (current === nextUseIcon ? current : nextUseIcon));
    };

    measure();
    window.addEventListener("resize", measure);
    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    resizeObserver?.observe(container);

    return () => {
      window.removeEventListener("resize", measure);
      resizeObserver?.disconnect();
    };
  }, [activeMobileTitle, activeMobileIconSrc]);

  const openMobileMenu = () => {
    if (isMemosPage) {
      window.dispatchEvent(new Event("iswi:memos-menu-open"));
      return;
    }
    setMobileNavOpen(true);
  };

  const handleMobileAuthButton = async () => {
    setMobileNavOpen(false);
    if (!isAuthenticated) {
      router.push("/auth/login");
      return;
    }
    try {
      await Promise.resolve(logout());
    } finally {
      router.push("/auth/login");
    }
  };

  const handleMobileCreate = (e: React.MouseEvent) => {
    if (isAuthenticated) return;
    e.preventDefault();
    setMobileNavOpen(false);
    router.push("/auth/login");
  };

  const showMobileHeaderStack = () => {
    setHideMobileHeader(false);
    window.dispatchEvent(
      new CustomEvent("feed-mobile-scroll", { detail: { hideHeader: false } })
    );
  };

  const handleMobileHeaderHandlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    mobileHeaderHandleStartYRef.current = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleMobileHeaderHandlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const startY = mobileHeaderHandleStartYRef.current;
    if (startY === null) return;
    if (event.clientY - startY >= 24) {
      mobileHeaderHandleStartYRef.current = null;
      showMobileHeaderStack();
    }
  };

  const handleMobileHeaderHandlePointerEnd = () => {
    mobileHeaderHandleStartYRef.current = null;
  };

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden">
      <header
        className="relative lg:hidden overflow-visible bg-card/95 backdrop-blur border-b border-border/80"
      >
        <div className="grid h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={openMobileMenu}
              aria-label="Open navigation menu"
              className="h-9 w-9 rounded-full border border-border/80 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
            <Link href="/feed" className="flex h-14 w-10 shrink-0 items-center justify-center" aria-label="Iswi-Linc home">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mobileBrandIconSrc} alt="Iswi-Linc" className="h-10 w-10 shrink-0 object-contain" />
            </Link>
          </div>
          <div ref={mobileTitleContainerRef} className="relative min-w-0 px-2 text-center">
            <span
              ref={mobileTitleMeasureRef}
              aria-hidden="true"
              className="invisible pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 whitespace-nowrap text-base font-bold leading-none"
            >
              {activeMobileTitle}
            </span>
            {useMobileTitleIcon && activeMobileIconSrc ? (
              <img
                src={activeMobileIconSrc}
                alt={activeMobileTitle}
                className="mx-auto h-8 w-8 object-contain"
              />
            ) : (
              <span className="block whitespace-nowrap text-base font-bold leading-none text-[#3C6F4D]">
                {activeMobileTitle}
              </span>
            )}
          </div>
          <div className="flex items-center justify-end gap-1">
            <Link
              href="/ballot-box"
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors"
              aria-label="Ballot Box"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={navIconSrc("ballot_box", activeNav === "ballot_box") ?? "/nav/vote_i.png"} alt="Ballot Box" className="w-5 h-5" />
            </Link>
            <Link
              href="/memos"
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors"
              aria-label="Memos"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={navIconSrc("memos", activeNav === "memos") ?? "/nav/messaging_i.png"} alt="Memos" className="w-5 h-5" />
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
        <div
          className={`overflow-hidden border-t border-border/70 transition-all duration-300 ease-out ${
            usesFeedLikeScrollBehavior && hideMobileHeader && !mobileNavOpen
              ? 'max-h-0 opacity-0 pointer-events-none'
              : 'max-h-12 opacity-100'
          }`}
        >
        <div className="h-12 px-3 flex items-center justify-between">
          <Link href="/feed" className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors" aria-label="Home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={navIconSrc("home", activeNav === "home") ?? "/nav/home_i.png"} alt="Home" className="w-5 h-5" />
          </Link>
          <Link href="/feed/explore" className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors" aria-label="Explore">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={navIconSrc("explore", activeNav === "explore") ?? "/nav/trend_i.png"} alt="Explore" className="w-5 h-5" />
          </Link>
          <Link href="/drafts" className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors" aria-label="Drafts">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={navIconSrc("drafts", activeNav === "drafts") ?? "/nav/primers_i.png"} alt="Drafts" className="w-5 h-5" />
          </Link>
          <Link href="/communities" className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors" aria-label="Communities">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={navIconSrc("communities", activeNav === "communities") ?? "/nav/communities_i.png"} alt="Communities" className="w-5 h-5" />
          </Link>
          <Link href="/the-floor" className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors" aria-label="The Floor">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={navIconSrc("the_floor", activeNav === "the_floor") ?? "/nav/main_floor_i.png"} alt="The Floor" className="w-5 h-5" />
          </Link>
            <Link href="/notifications" className="relative h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors" aria-label="Notifications">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={navIconSrc("notifications", activeNav === "notifications") ?? "/nav/notifications_i.png"} alt="Notifications" className="w-5 h-5" />
              {unreadNotifications > 0 ? (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] leading-4 font-semibold text-center">
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </span>
              ) : null}
            </Link>
          <Link href="/settings" className="rounded-full hover:ring-2 hover:ring-primary/40 transition-all" aria-label="Settings">
            <Avatar src={user?.avatar || ""} name={user?.displayName || "User"} size="sm" />
          </Link>
        </div>
        </div>
        {usesFeedLikeScrollBehavior && hideMobileHeader && !mobileNavOpen ? (
          <button
            type="button"
            aria-label="Pull down to show hidden header controls"
            onClick={showMobileHeaderStack}
            onPointerDown={handleMobileHeaderHandlePointerDown}
            onPointerMove={handleMobileHeaderHandlePointerMove}
            onPointerUp={handleMobileHeaderHandlePointerEnd}
            onPointerCancel={handleMobileHeaderHandlePointerEnd}
            className="absolute left-1/2 top-full z-30 flex h-5 w-24 -translate-x-1/2 items-start justify-center rounded-b-full border-x border-b border-border/80 bg-card/95 pt-1 shadow-sm touch-none"
          >
            <span className="h-1.5 w-10 rounded-full bg-muted-foreground/50" />
          </button>
        ) : null}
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
                <img src={mobileBrandIconSrc} alt="Iswi-Linc" className="h-10 w-10 shrink-0 object-contain" />
                <span>Iswi-Linc</span>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggle()}
                  aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
                  className="h-9 w-9 rounded-full border border-border/80 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors"
                >
                  {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="h-9 w-9 rounded-full border border-border/80 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide -mx-2 px-2">
              <nav className="flex flex-col gap-2">
                {navItems.map((item) => {
                  const iconSet = navIcons[item.id];
                  let iconSrc: string | null = null;
                  if (iconSet) {
                    if (activeNav === item.id) {
                      iconSrc = isDark ? iconSet.darkActive ?? iconSet.active : iconSet.active;
                    } else {
                      iconSrc = isDark ? iconSet.darkInactive ?? iconSet.inactive : iconSet.inactive;
                    }
                  }
                  const isExternal = (item as any).external === true;
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => {
                        setMobileNavOpen(false);
                        setActiveNav(item.id);
                      }}
                      {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-muted transition-colors group"
                    >
                      <Checkbox
                        checked={activeNav === item.id}
                        className="relative -top-1 w-7 h-7 border-0 custom-checkbox checkbox-no-bg"
                      />
                      {iconSrc ? <img src={iconSrc} alt="" className="w-5 h-5" /> : null}
                      <span className="font-medium text-foreground group-hover:text-[#30AD08]">
                        {item.label}
                      </span>
                      {item.id === "notifications" && unreadNotifications > 0 ? (
                        <span className="ml-auto min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] leading-[18px] font-semibold text-center">
                          {unreadNotifications > 99 ? "99+" : unreadNotifications}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </nav>

              <div className="pt-4">
                <Link href="/create" onClick={() => setMobileNavOpen(false)}>
                  <button
                    onClick={handleMobileCreate}
                    className={[
                      "w-full flex items-center justify-center gap-2 font-medium py-3 px-4 rounded-xl transition-all",
                      isAuthenticated
                        ? "bg-primary hover:bg-primary/90 text-primary-foreground hover:shadow-glow"
                        : "bg-muted text-muted-foreground cursor-pointer hover:bg-muted/80",
                    ].join(" ")}
                    title={isAuthenticated ? "Create" : "Login to create"}
                  >
                    <PlusCircle className="w-5 h-5" />
                    <span>Create</span>
                  </button>
                </Link>
              </div>
            </div>

            <div className="pt-4 border-t border-border">
              <button
                onClick={handleMobileAuthButton}
                className={[
                  "flex items-center gap-3 px-4 py-3 rounded-xl w-full transition-all",
                  isAuthenticated
                    ? "text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    : "bg-primary text-primary-foreground hover:bg-primary/90",
                ].join(" ")}
              >
                {isAuthenticated ? (
                  <>
                    <img src={isDark ? "/nav/logout_a_drk.png" : "/nav/logout_a.png"} alt="" className="w-5 h-5" />
                    <span>Logout</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-5 h-5" />
                    <span>Login / Register</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      <Dialog open={showGuestPrompt} onOpenChange={(open) => setShowGuestPrompt(open)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Join Iswi-Linc</DialogTitle>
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
      <Dialog open={showNotificationPrompt} onOpenChange={setShowNotificationPrompt}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Enable Notifications?</DialogTitle>
            <DialogDescription>
              Get call and activity alerts in your browser. You can choose now or be reminded in 3 days.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2 pt-2">
            <Button onClick={handleNotificationGrant} isLoading={isNotificationPromptBusy}>
              Grant
            </Button>
            <Button variant="secondary" onClick={handleNotificationDeny} disabled={isNotificationPromptBusy}>
              Deny
            </Button>
            <Button variant="ghost" onClick={handleNotificationRemindLater} disabled={isNotificationPromptBusy}>
              Remind me later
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
            className={`flex flex-col min-h-0 min-w-0 overflow-y-auto scrollbar-hide ${
              isMemosPage || isTheFloorPage ? "flex-1 w-full max-w-none" : "flex-none w-full max-w-[39.6rem]"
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
