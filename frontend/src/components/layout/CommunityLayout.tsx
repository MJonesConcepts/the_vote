'use client';

/* eslint-disable @next/next/no-img-element */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Activity, BarChart2, ChevronDown, ChevronUp, Globe, HelpCircle,
  Home, Info, MoreHorizontal, Plus, Search, Settings, Shield, Users, Vote, X,
} from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuthStore } from '@/store/auth';
import { useAppTheme } from '@/lib/appTheme';
import { notifications, communities, type Community } from '@/lib/api';
import AppThemeController from '@/components/ui/AppThemeController';
import { NOTIFICATION_COUNT_EVENT, type NotificationCountDetail } from '@/lib/notificationEvents';

interface CommunityLayoutProps {
  children: React.ReactNode;
}

const CENTER_NAV = [
  { id: 'home',        label: 'Home',        href: '/feed',        icon: '/nav/home_i.png',        activeIcon: '/nav/home_a.png'        },
  { id: 'associates',  label: 'Associates',  href: '/associates',  icon: '/nav/associates_i.png',  activeIcon: '/nav/associates_a.png', darkActiveIcon: '/nav/associates_a_drk.png' },
  { id: 'the_floor',   label: 'The Floor',   href: '/the-floor',   icon: '/nav/main_floor_i.png',  activeIcon: '/nav/main_floor_a.png', darkActiveIcon: '/nav/main_floor_a_drk.png' },
  { id: 'communities', label: 'Communities', href: '/communities', icon: '/nav/communities_i.png', activeIcon: '/nav/communities_a.png' },
];

export default function CommunityLayout({ children }: CommunityLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, isAuthenticated } = useAuthStore();
  const { theme } = useAppTheme();
  const isDark = theme === 'dark';
  const brandIconSrc = isDark ? '/share/iswi-linc_logo_drk.png' : '/share/iswi-linc_logo.png';
  const mobileBrandIconSrc = isDark ? '/share/iswi-linc_icon_drk.png' : '/share/iswi-linc_icon.png';

  const [searchQuery, setSearchQuery] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [myCommunities, setMyCommunities] = useState<Community[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [useMobileTitleIcon, setUseMobileTitleIcon] = useState(false);
  const mobileTitleContainerRef = useRef<HTMLDivElement | null>(null);
  const mobileTitleMeasureRef = useRef<HTMLSpanElement | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);

  // Detect if we're on a specific community page
  const communityMatch = pathname.match(/^\/communities\/([^/]+)(?:\/|$)/);
  const activeCommunityId = communityMatch ? communityMatch[1] : null;
  const activeCommunity = activeCommunityId
    ? myCommunities.find((c) => c.id === activeCommunityId) ?? null
    : null;
  const userRole = activeCommunity?.role ?? null;
  const isAdmin = userRole === 'ADMIN';
  const isMod = userRole === 'ADMIN' || userRole === 'MODERATOR';
  const isCommunitiesRoot = pathname === '/communities' || pathname === '/communities/';
  const communitiesView = searchParams.get('view');
  const activeCommunityTab = searchParams.get('tab') ?? 'discussion';
  const mobileCommunityTitle = activeCommunity?.name ?? 'Communities';
  const mobileCommunityIconSrc = '/nav/communities_a.png';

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
    window.addEventListener('resize', measure);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    resizeObserver?.observe(container);

    return () => {
      window.removeEventListener('resize', measure);
      resizeObserver?.disconnect();
    };
  }, [mobileCommunityTitle]);

  useEffect(() => {
    if (!isAuthenticated) { setUnreadCount(0); return; }
    notifications.getFeed(1, 100)
      .then((res) => setUnreadCount((res.data || []).filter((n) => !n.isRead).length))
      .catch(() => {});
  }, [isAuthenticated, pathname]);

  useEffect(() => {
    const onCountChange = (event: Event) => {
      const detail = (event as CustomEvent<NotificationCountDetail>).detail ?? {};
      if (typeof detail.count === 'number') {
        setUnreadCount(Math.max(0, detail.count));
        return;
      }
      if (typeof detail.delta === 'number') {
        setUnreadCount((prev) => Math.max(0, prev + detail.delta!));
      }
    };

    window.addEventListener(NOTIFICATION_COUNT_EVENT, onCountChange as EventListener);
    return () => window.removeEventListener(NOTIFICATION_COUNT_EVENT, onCountChange as EventListener);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) { setMyCommunities([]); return; }
    communities.getMine()
      .then((res) => setMyCommunities(res.data || []))
      .catch(() => {});
  }, [isAuthenticated]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  function iconSrc(base: string) {
    if (!isDark) return base;
    return base.replace('_i.png', '_iw.png');
  }

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden">
      <AppThemeController />
      <header className="lg:hidden shrink-0 bg-card/95 backdrop-blur border-b border-border/80 z-20">
        <div className="grid h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="h-9 w-9 rounded-full border border-border/80 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
            <Link href="/communities" className="flex h-14 w-10 shrink-0 items-center justify-center" aria-label="Communities">
              <img src={mobileBrandIconSrc} alt="Iswi-Linc" className="h-10 w-10 shrink-0 object-contain" />
            </Link>
          </div>
          <div ref={mobileTitleContainerRef} className="relative min-w-0 px-2 text-center">
            <span
              ref={mobileTitleMeasureRef}
              aria-hidden="true"
              className="invisible pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 whitespace-nowrap text-base font-bold leading-none"
            >
              {mobileCommunityTitle}
            </span>
            {useMobileTitleIcon ? (
              <img
                src={mobileCommunityIconSrc}
                alt={mobileCommunityTitle}
                className="mx-auto h-8 w-8 object-contain"
              />
            ) : (
              <span className="block whitespace-nowrap text-base font-bold leading-none text-[#3C6F4D]">
                {mobileCommunityTitle}
              </span>
            )}
          </div>
          <div className="flex items-center justify-end gap-1">
            <Link
              href="/ballot-box"
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors"
              aria-label="Ballot Box"
            >
              <img src={iconSrc('/nav/vote_i.png')} alt="Ballot Box" className="w-5 h-5" />
            </Link>
            <Link
              href="/memos"
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors"
              aria-label="Memos"
            >
              <img src={iconSrc('/nav/messaging_i.png')} alt="Memos" className="w-5 h-5" />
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
          {CENTER_NAV.map((item) => {
            const active = item.id === 'communities'
              ? pathname.startsWith('/communities')
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.id}
                href={item.href}
                className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors"
                aria-label={item.label}
              >
                <img src={active ? (isDark ? item.darkActiveIcon ?? item.activeIcon : item.activeIcon) : iconSrc(item.icon)} alt={item.label} className="w-5 h-5" />
              </Link>
            );
          })}
          <Link
            href="/notifications"
            className="relative h-9 w-9 rounded-full flex items-center justify-center hover:bg-muted/70 transition-colors"
            aria-label="Notifications"
          >
            <img src={iconSrc('/nav/notifications_i.png')} alt="Notifications" className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-0 right-0 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] leading-4 font-semibold text-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Link>
        </div>
      </header>

      {/* ── Header ── */}
      <header className="hidden lg:flex h-14 shrink-0 bg-card border-b border-border items-center px-3 gap-2 z-20">

        {/* Left: logo + search */}
        <div className="flex items-center gap-2 w-[260px] shrink-0">
          <Link href="/feed" className="shrink-0">
            <img src={brandIconSrc} alt="Iswi-Linc" className="w-12 h-12 object-contain" />
          </Link>
          <form onSubmit={handleSearch} className="flex flex-1 items-center gap-1.5 rounded-full bg-[#DCEAE0] px-3 h-9 dark:bg-muted">
            <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Iswi-Linc"
              className="flex-1 min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
            />
          </form>
        </div>

        {/* Center: nav icons */}
        <div className="flex-1 flex items-stretch justify-center">
          {CENTER_NAV.map((item) => {
            const active = item.id === 'communities'
              ? pathname.startsWith('/communities')
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.id}
                href={item.href}
                title={item.label}
                className={`w-[125px] flex items-center justify-center transition-colors h-14 border-b-[3px] ${
                  active ? 'border-primary' : 'border-transparent hover:bg-muted/60 hover:border-border'
                }`}
              >
                <img
                  src={active ? (isDark ? item.darkActiveIcon ?? item.activeIcon : item.activeIcon) : iconSrc(item.icon)}
                  alt={item.label}
                  className="w-6 h-6"
                />
              </Link>
            );
          })}
        </div>

        {/* Right: memos, notifications, avatar, hamburger — right to left in layout */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Menu */}
          <button
            onClick={() => setDrawerOpen(true)}
            className="w-9 h-9 rounded-full bg-muted hover:bg-muted/80 flex items-center justify-center transition-colors"
            title="Menu"
          >
            <MoreHorizontal className="w-5 h-5 text-foreground" />
          </button>

          {/* Memos */}
          <Link
            href="/memos"
            className="w-9 h-9 rounded-full bg-muted hover:bg-muted/80 flex items-center justify-center transition-colors"
            title="Memos"
          >
            <img src={iconSrc('/nav/messaging_i.png')} alt="Memos" className="w-5 h-5" />
          </Link>

          {/* Notifications */}
          <Link
            href="/notifications"
            className="relative w-9 h-9 rounded-full bg-muted hover:bg-muted/80 flex items-center justify-center transition-colors"
            title="Notifications"
          >
            <img src={iconSrc('/nav/notifications_i.png')} alt="Notifications" className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] leading-4 font-semibold text-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Link>

          {/* Avatar */}
          {user ? (
            <Link href="/settings" title="Settings">
              <Avatar src={user.avatar} name={user.displayName || user.username} size="sm" className="cursor-pointer hover:ring-2 hover:ring-primary/40 transition-all" />
            </Link>
          ) : (
            <Link href="/auth/login" className="text-xs font-medium text-primary hover:underline px-2">
              Login
            </Link>
          )}
        </div>
      </header>

      {/* ── Body ── */}
      <div className="flex flex-1 min-h-0">

        {/* Left sidebar */}
        <aside className="hidden lg:flex w-[280px] shrink-0 flex-col border-r border-border overflow-y-auto scrollbar-hide">

          {activeCommunity ? (
            /* ── Community-specific nav (Facebook Groups style) ── */
            <div className="p-3 space-y-1">
              {/* Community identity */}
              <div className="flex items-center gap-3 px-2 py-3 mb-1">
                <Avatar src={activeCommunity.avatar ?? undefined} name={activeCommunity.name} size="md" className="shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-foreground leading-tight truncate">{activeCommunity.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {activeCommunity.isPublic ? 'Public' : 'Private'} · {activeCommunity.memberCount.toLocaleString()} members
                  </p>
                </div>
              </div>

              {/* Primary nav */}
              {[
                { label: 'Community home', href: `?tab=discussion`, icon: Home, tab: 'discussion' },
                { label: 'Overview', href: `?tab=about`, icon: Info, tab: 'about' },
              ].map(({ label, href, icon: Icon, tab }) => {
                const active = pathname.includes(activeCommunityId!) && new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '').get('tab') === tab;
                return (
                  <Link key={label} href={`/communities/${activeCommunityId}${href}`}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${active ? 'bg-primary/10 text-primary' : 'hover:bg-muted text-foreground'}`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    {label}
                  </Link>
                );
              })}

              <div className="pt-2 border-t border-border" />

              {/* Manage */}
              <p className="px-3 pt-1 pb-0.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Manage</p>
              {[
                { label: 'Drafts', href: `?tab=drafts`, icon: Vote },
                ...((activeCommunity as any).hasPrimerSuperuser ? [{ label: 'Primers', href: `?tab=primers`, icon: Info }] : []),
                { label: 'Propositions', href: `?tab=propositions`, icon: Vote },
                { label: 'Members', href: `?tab=members`, icon: Users },
              ].map(({ label, href, icon: Icon }) => (
                <Link key={label} href={`/communities/${activeCommunityId}${href}`}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-muted text-foreground transition-colors"
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  {label}
                </Link>
              ))}

              {/* Admin tools — ADMIN/MOD only */}
              {isMod && (
                <>
                  <div className="pt-2 border-t border-border" />
                  <button
                    onClick={() => setAdminOpen((v) => !v)}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide hover:text-foreground transition-colors"
                  >
                    Admin tools
                    {adminOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  {adminOpen && (
                    <div className="space-y-0.5">
                      {[
                        { label: 'Activity log',     icon: Activity, href: `?tab=about`   },
                        { label: 'Governance',       icon: Shield,   href: `?tab=admin` },
                        { label: 'Community roles',  icon: Shield,   href: `?tab=members` },
                        { label: 'Member requests',  icon: Users,    href: `?tab=members` },
                      ].map(({ label, icon: Icon, href }) => (
                        <Link key={label} href={`/communities/${activeCommunityId}${href}`}
                          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-muted text-foreground transition-colors"
                        >
                          <Icon className="w-5 h-5 shrink-0" />
                          {label}
                        </Link>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* Settings — ADMIN only */}
              {isAdmin && (
                <>
                  <div className="pt-2 border-t border-border" />
                  <button
                    onClick={() => setSettingsOpen((v) => !v)}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide hover:text-foreground transition-colors"
                  >
                    Settings
                    {settingsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  {settingsOpen && (
                    <div className="space-y-0.5">
                      <Link href={`/communities/${activeCommunityId}?tab=admin`}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-muted text-foreground transition-colors"
                      >
                        <Settings className="w-5 h-5 shrink-0" />
                        Community settings
                      </Link>
                    </div>
                  )}
                </>
              )}

              {/* Insights — ADMIN only */}
              {isAdmin && (
                <>
                  <div className="pt-2 border-t border-border" />
                  <button
                    onClick={() => setInsightsOpen((v) => !v)}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide hover:text-foreground transition-colors"
                  >
                    Insights
                    {insightsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  {insightsOpen && (
                    <div className="space-y-0.5">
                      {[
                        { label: 'Growth',              icon: BarChart2 },
                        { label: 'Engagement',          icon: BarChart2 },
                        { label: 'Admins & moderators', icon: Shield    },
                        { label: 'Participants',         icon: Users     },
                      ].map(({ label, icon: Icon }) => (
                        <button key={label}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-muted text-foreground transition-colors text-left opacity-60 cursor-not-allowed"
                          disabled title="Coming soon"
                        >
                          <Icon className="w-5 h-5 shrink-0" />
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* Support */}
              <div className="pt-2 border-t border-border" />
              <button
                onClick={() => setSupportOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide hover:text-foreground transition-colors"
              >
                Support
                {supportOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              {supportOpen && (
                <div className="space-y-0.5">
                  <button className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-muted text-foreground transition-colors text-left opacity-60 cursor-not-allowed" disabled>
                    <HelpCircle className="w-5 h-5 shrink-0" />Help Centre
                  </button>
                  <Link href="/communities" className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-muted text-foreground transition-colors">
                    <Globe className="w-5 h-5 shrink-0" />Communities hub
                  </Link>
                </div>
              )}

              {/* Other communities the user is in */}
              {myCommunities.filter((c) => c.id !== activeCommunityId).length > 0 && (
                <div className="pt-3 border-t border-border mt-2">
                  <p className="px-3 pb-1 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Your other communities</p>
                  {myCommunities.filter((c) => c.id !== activeCommunityId).map((c) => (
                    <Link key={c.id} href={`/communities/${c.id}`}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm hover:bg-muted text-foreground transition-colors"
                    >
                      <Avatar src={c.avatar ?? undefined} name={c.name} size="sm" className="shrink-0" />
                      <span className="truncate font-medium">{c.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

          ) : (
            /* ── Discovery sidebar ── */
            <div className="p-3 space-y-1">
              <div className="flex items-center justify-between px-2 py-2">
                <h2 className="text-lg font-bold text-foreground">Communities</h2>
              </div>

              {/* Primary nav — matches main LeftSidebar style */}
              {[
                { label: 'Your feed',         href: '/feed',        active: false,                                                       icon: { active: '/nav/home_a.png',        inactive: '/nav/home_i.png',        darkInactive: '/nav/home_iw.png'        } },
                { label: 'Explore',           href: '/communities',           active: isCommunitiesRoot && communitiesView !== 'mine', icon: { active: '/nav/trend_a.png',       inactive: '/nav/trend_i.png',       darkInactive: '/nav/trend_iw.png'       } },
                { label: 'Your Communities',  href: '/communities?view=mine', active: isCommunitiesRoot && communitiesView === 'mine', icon: { active: '/nav/communities_a.png', inactive: '/nav/communities_i.png', darkInactive: '/nav/communities_iw.png' } },
              ].map(({ label, href, active, icon }) => {
                const src = active ? icon.active : (isDark ? icon.darkInactive : icon.inactive);
                return (
                  <Link key={label} href={href}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${active ? 'bg-primary/10 text-primary' : 'hover:bg-muted text-foreground'}`}
                  >
                    <Checkbox checked={active} className="relative -top-0.5 w-7 h-7 border-0 custom-checkbox checkbox-no-bg" />
                    <img src={src} alt="" className="w-5 h-5" />
                    <span className="font-medium text-sm">{label}</span>
                  </Link>
                );
              })}

              <div className="pt-2 pb-1 border-t border-border" />

              {/* Create new community */}
              {isAuthenticated && (
                <Link href="/communities/new"
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold text-foreground hover:bg-muted transition-colors"
                >
                  <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shrink-0 text-primary-foreground font-bold text-lg leading-none">+</div>
                  Create new community
                </Link>
              )}

              {/* Groups you manage */}
              {myCommunities.filter((c) => c.role === 'ADMIN').length > 0 && (
                <div className="pt-2">
                  <div className="flex items-center justify-between px-3 mb-1">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Communities you manage</p>
                    <Link href="/communities?view=mine" className="text-xs text-primary hover:underline">See all</Link>
                  </div>
                  {myCommunities.filter((c) => c.role === 'ADMIN').map((c) => (
                    <Link key={c.id} href={`/communities/${c.id}`}
                      className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${pathname.startsWith(`/communities/${c.id}`) ? 'bg-primary/10 text-primary' : 'hover:bg-muted text-foreground'}`}
                    >
                      <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-card">
                        {c.avatar ? <img src={c.avatar} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-primary font-bold">{c.name.charAt(0)}</div>}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-sm leading-tight">{c.name}</p>
                        <p className="text-xs text-muted-foreground">{c.memberCount.toLocaleString()} members</p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              {/* Groups you've joined */}
              {myCommunities.filter((c) => c.role !== 'ADMIN').length > 0 && (
                <div className="pt-2">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide px-3 mb-1">Communities you&apos;ve joined</p>
                  {myCommunities.filter((c) => c.role !== 'ADMIN').map((c) => (
                    <Link key={c.id} href={`/communities/${c.id}`}
                      className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${pathname.startsWith(`/communities/${c.id}`) ? 'bg-primary/10 text-primary' : 'hover:bg-muted text-foreground'}`}
                    >
                      <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-card">
                        {c.avatar ? <img src={c.avatar} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-primary font-bold">{c.name.charAt(0)}</div>}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-sm leading-tight">{c.name}</p>
                        <p className="text-xs text-muted-foreground">{c.memberCount.toLocaleString()} members</p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>

        {/* Main content */}
        <main className="flex-1 min-h-0 overflow-y-auto scrollbar-hide">
          {children}
        </main>
      </div>

      {/* ── Communities drawer ── */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50">
          <button
            aria-label="Close menu"
            className="absolute inset-0 bg-black/45"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="absolute right-0 top-0 h-full w-[80%] max-w-[300px] bg-card border-l border-border shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-border shrink-0">
              <div className="flex min-w-0 items-center gap-2">
                <img src={mobileBrandIconSrc} alt="Iswi-Linc" className="h-10 w-10 object-contain" />
                <span className="truncate font-bold text-lg text-primary">
                  {mobileCommunityTitle}
                </span>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="w-9 h-9 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto scrollbar-hide p-3 space-y-1">
              {activeCommunity ? (
                <>
                  {[
                    { label: 'Community home', href: `/communities/${activeCommunityId}?tab=discussion`, icon: Home, active: activeCommunityTab === 'discussion' },
                    { label: 'Overview', href: `/communities/${activeCommunityId}?tab=about`, icon: Info, active: activeCommunityTab === 'about' },
                    { label: 'Drafts', href: `/communities/${activeCommunityId}?tab=drafts`, icon: Vote, active: activeCommunityTab === 'drafts' },
                    ...((activeCommunity as any).hasPrimerSuperuser
                      ? [{ label: 'Primers', href: `/communities/${activeCommunityId}?tab=primers`, icon: Info, active: activeCommunityTab === 'primers' }]
                      : []),
                    { label: 'Members', href: `/communities/${activeCommunityId}?tab=members`, icon: Users, active: activeCommunityTab === 'members' },
                    ...(isMod
                      ? [{ label: 'Settings', href: `/communities/${activeCommunityId}?tab=settings`, icon: Settings, active: activeCommunityTab === 'settings' }]
                      : []),
                  ].map(({ label, href, icon: Icon, active }) => (
                    <Link
                      key={label}
                      href={href}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${active ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-muted'}`}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      {label}
                    </Link>
                  ))}
                  <div className="my-2 border-t border-border" />
                  <Link
                    href="/communities"
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                  >
                    <Globe className="h-5 w-5 shrink-0" />
                    Communities hub
                  </Link>
                </>
              ) : (
                <>
                  {[
                    { label: 'Explore communities', href: '/communities', icon: Globe, active: isCommunitiesRoot && communitiesView !== 'mine' },
                    { label: 'Your communities', href: '/communities?view=mine', icon: Users, active: isCommunitiesRoot && communitiesView === 'mine' },
                    ...(isAuthenticated ? [{ label: 'Create community', href: '/communities/new', icon: Plus, active: false }] : []),
                  ].map(({ label, href, icon: Icon, active }) => (
                    <Link
                      key={label}
                      href={href}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${active ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-muted'}`}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      {label}
                    </Link>
                  ))}
                </>
              )}
              {myCommunities.length > 0 && (
                <div className="pt-3">
                  <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Your Communities
                  </p>
                  {myCommunities.map((community) => (
                    <Link
                      key={community.id}
                      href={`/communities/${community.id}`}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${pathname.startsWith(`/communities/${community.id}`) ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-muted'}`}
                    >
                      <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg bg-muted">
                        {community.avatar ? (
                          <img src={community.avatar} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-sm font-bold text-primary">
                            {community.name.charAt(0)}
                          </div>
                        )}
                      </div>
                      <span className="truncate font-medium">{community.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
