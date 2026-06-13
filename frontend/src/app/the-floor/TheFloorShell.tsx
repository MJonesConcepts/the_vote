'use client';

/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Bell, ChevronDown, ChevronUp, Menu, Mic, Plus, Search, X,
} from 'lucide-react';
import { Avatar, Button } from '@/components/ui';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuthStore } from '@/store/auth';
import { channels as channelApi, type Channel as ApiChannel } from '@/lib/api';

const floorNav = [
  { id: 'main',       label: 'Main',        href: '/the-floor',             icon: { active: '/nav/main_floor_a_drk.png', inactive: '/nav/main_floor_iw.png' } },
  { id: 'history',    label: 'History',     href: '/the-floor/history',     icon: { active: '/nav/history_a_drk.png',    inactive: '/nav/history_iw.png'    } },
  { id: 'playlists',  label: 'Playlists',   href: '/the-floor/playlists',   icon: { active: '/nav/playlist_a_drk.png',   inactive: '/nav/playlist_iw.png'   } },
  { id: 'favorites',  label: 'Favorites',   href: '/the-floor/favorites',   icon: { active: '/nav/favorites_a_drk.png',  inactive: '/nav/favorites_iw.png'  } },
  { id: 'your_videos',label: 'Your videos', href: '/the-floor/your-videos', icon: { active: '/nav/video_a_drk.png',      inactive: '/nav/video_iw.png'      } },
  { id: 'settings',   label: 'Settings',    href: '/the-floor/settings',    icon: { active: '/nav/settings_a_drk.png',   inactive: '/nav/settings_iw.png'   } },
  { id: 'help',       label: 'Help',        href: '/the-floor/help',        icon: { active: '/nav/help_a_drk.png',       inactive: '/nav/help_w.png'        } },
  { id: 'feedback',   label: 'Feedback',    href: '/the-floor/feedback',    icon: { active: '/nav/feedback_a_drk.png',   inactive: '/nav/feedback_w.png'    } },
];

function getActiveId(pathname: string) {
  if (pathname.startsWith('/the-floor/history'))    return 'history';
  if (pathname.startsWith('/the-floor/playlists'))  return 'playlists';
  if (pathname.startsWith('/the-floor/favorites'))  return 'favorites';
  if (pathname.startsWith('/the-floor/your-videos'))return 'your_videos';
  if (pathname.startsWith('/the-floor/settings'))   return 'settings';
  if (pathname.startsWith('/the-floor'))            return 'main';
  return null;
}

export default function TheFloorShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, isAuthenticated } = useAuthStore();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isNavCollapsed, setIsNavCollapsed] = useState(false);
  const [navExpanded, setNavExpanded] = useState(false);
  const [subsExpanded, setSubsExpanded] = useState(false);
  const [subscriptions, setSubscriptions] = useState<ApiChannel[]>([]);
  const [isSubsLoading, setIsSubsLoading] = useState(false);
  const [searchValue, setSearchValue] = useState(searchParams.get('q') ?? '');

  const activeId = getActiveId(pathname);
  const isSettings = pathname.startsWith('/the-floor/settings');
  const isPlaylistsPage = pathname.startsWith('/the-floor/playlists');
  const headerAvatar = user?.avatar ?? null;

  const visibleNav = navExpanded ? floorNav : floorNav.slice(0, 5);
  const visibleSubs = subsExpanded ? subscriptions : subscriptions.slice(0, 5);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isAuthenticated) { setSubscriptions([]); return; }
    setIsSubsLoading(true);
    channelApi.subscriptions(50)
      .then((res) => setSubscriptions(res.data ?? []))
      .catch(() => {})
      .finally(() => setIsSubsLoading(false));
  }, [isAuthenticated]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchValue.trim();
    const params = new URLSearchParams(searchParams.toString());
    if (q) params.set('q', q); else params.delete('q');
    router.replace(`${pathname}?${params.toString()}`, { scroll: false } as never);
  }


  return (
    <div className="fixed inset-0 flex flex-col bg-[#0c1412] text-slate-100">
      {/* ── Header ── */}
      <header className="border-b border-emerald-900/60 bg-[#111c19]/90 backdrop-blur shrink-0">
        <div className="grid h-14 grid-cols-5 items-center px-4 lg:hidden">
          <button
            className="justify-self-center p-2 rounded-lg hover:bg-emerald-900/40"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Toggle navigation"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Link href="/feed" aria-label="Back to home feed" className="justify-self-center h-10 w-10 flex items-center justify-center">
            <img src="/share/iswi-linc_icon_drk.png" className="h-10 w-10 object-contain" alt="Iswi-Linc" />
          </Link>
          <Link href="/the-floor" aria-label="The Floor" className="justify-self-center h-12 w-12 flex items-center justify-center">
            <img src="/nav/video_a_drk.png" className="h-12 w-12 object-contain" alt="" />
          </Link>
          <button className="justify-self-center h-12 w-12 rounded-full hover:bg-emerald-900/50 flex items-center justify-center" aria-label="Notifications">
            <Bell className="w-5 h-5" />
          </button>
          <Avatar src={headerAvatar} name={user?.displayName || 'User'} size="sm" className="h-12 w-12 justify-self-center" />
        </div>
        <div className="hidden h-14 items-center justify-between px-4 gap-3 lg:flex">
          {/* Left: hamburger / collapse + logo */}
          <div className="flex items-center min-w-0 gap-3">
            <button
              className="inline-flex p-2 rounded-lg hover:bg-emerald-900/40"
              onClick={() => setIsNavCollapsed((v) => !v)}
              aria-label={isNavCollapsed ? 'Expand navigation' : 'Collapse navigation'}
            >
              {isNavCollapsed ? <Menu className="w-5 h-5" /> : <X className="w-5 h-5" />}
            </button>
            <div className="flex items-center min-w-0">
              <Link href="/feed" aria-label="Back to home feed" className="mx-[15px] h-10 w-10 flex items-center justify-center shrink-0">
                <img src="/share/iswi-linc_icon_drk.png" className="h-10 w-10 object-contain" alt="Iswi-Linc" />
              </Link>
              <Link href="/the-floor" aria-label="The Floor" className="h-12 w-12 flex items-center justify-center shrink-0">
                <img src="/nav/video_a_drk.png" className="h-12 w-12 object-contain" alt="" />
              </Link>
              <Link href="/the-floor" className="h-12 flex items-center text-2xl font-display font-bold leading-none text-[#3C6F4D] truncate">
                The Floor
              </Link>
            </div>
          </div>

          {/* Center: search bar */}
          <div className="hidden lg:flex flex-1 items-center justify-center px-3">
            <div className="max-w-xl w-full flex items-center gap-2">
              <form onSubmit={handleSearch} className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-200/70" />
                <input
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  placeholder="Search videos"
                  className="w-full pl-9 pr-3 py-2 rounded-full bg-[#0f1a17] border border-emerald-900/70 text-sm text-emerald-50 placeholder:text-emerald-200/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </form>
              <button type="button" className="w-10 h-10 rounded-full bg-emerald-900/40 hover:bg-emerald-900/60 flex items-center justify-center">
                <Mic className="w-5 h-5 text-emerald-100/80" />
              </button>
            </div>
          </div>

          {/* Right: create, bell, avatar */}
          <div className="flex items-center justify-end gap-2 shrink-0">
            {isPlaylistsPage ? (
              <Link href="/the-floor/playlists/create" className="hidden sm:flex">
                <Button size="sm" className="h-9 gap-1.5 bg-[#30AD08] px-3 text-white hover:bg-[#278F07]">
                  <Plus className="w-4 h-4" /> Create playlist
                </Button>
              </Link>
            ) : (
              <Link href="/the-floor/upload" className="hidden sm:flex">
                <Button size="sm" className="h-9 gap-1.5 bg-[#30AD08] px-3 text-white hover:bg-[#278F07]">
                  <Plus className="w-4 h-4" /> Create
                </Button>
              </Link>
            )}
            <button className="h-12 w-12 rounded-full hover:bg-emerald-900/50 flex items-center justify-center">
              <Bell className="w-5 h-5" />
            </button>
            <Avatar src={headerAvatar} name={user?.displayName || 'User'} size="sm" className="h-12 w-12" />
          </div>
        </div>

        {/* Mobile search row */}
        <div className="lg:hidden px-4 pb-3">
          <form onSubmit={handleSearch} className="flex items-center gap-2">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-200/70" />
              <input
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search videos"
                className="w-full pl-9 pr-3 py-2 rounded-full bg-[#0f1a17] border border-emerald-900/70 text-sm text-emerald-50 placeholder:text-emerald-200/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>
            <button type="button" className="h-10 w-10 rounded-full bg-emerald-900/40 hover:bg-emerald-900/60 flex items-center justify-center shrink-0">
              <Mic className="w-5 h-5 text-emerald-100/80" />
            </button>
          </form>
        </div>
      </header>

      {/* ── Body ── */}
      <div className="flex flex-1 min-h-0">
        {/* Mobile nav overlay */}
        {mobileNavOpen && (
          <div className="fixed inset-x-0 top-auto bottom-0 z-40" style={{ top: 0 }}>
            <button className="absolute inset-0 bg-black/50" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />
            <aside className="absolute left-0 top-0 h-full w-72 bg-[#0f1a17] border-r border-emerald-900/60 overflow-y-auto">
              <div className="p-4 space-y-6 w-full">
                <Link href="/feed" onClick={() => setMobileNavOpen(false)} className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-emerald-900/40">
                  <Checkbox checked={false} className="relative -top-0.5 w-7 h-7 border-0 custom-checkbox floor-checkbox checkbox-no-bg" />
                  <img src="/nav/home_a_drk.png" alt="" className="w-5 h-5" />
                  <span>Home</span>
                </Link>
                <div className="space-y-2">
                  <p className="text-xs uppercase text-emerald-200/70 px-3">The Floor</p>
                  {visibleNav.map((item) => (
                    <div key={item.id} onClick={() => setMobileNavOpen(false)}>
                      <Link href={item.href}
                        className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${activeId === item.id ? 'bg-emerald-900/50 text-emerald-50 font-semibold' : 'hover:bg-emerald-900/40'}`}>
                        <Checkbox checked={activeId === item.id} className="relative -top-0.5 w-7 h-7 border-0 custom-checkbox floor-checkbox checkbox-no-bg" />
                        <img src={activeId === item.id ? item.icon.active : item.icon.inactive} alt="" className="w-5 h-5" />
                        <span className="text-sm font-medium">{item.label}</span>
                      </Link>
                    </div>
                  ))}
                  <button onClick={() => setNavExpanded((v) => !v)} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-emerald-200/70 hover:text-emerald-50">
                    {navExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    {navExpanded ? 'Show less' : 'Show more'}
                  </button>
                </div>
                <div className="pt-4 border-t border-emerald-900/70">
                  <Link href="/feed" className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-emerald-900/40 transition-colors text-emerald-200/70">
                    <img src="/nav/logout_a_drk.png" alt="" className="w-4 h-4" /> Exit
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* Desktop sidebar — hidden on settings (settings has its own sidebar nav) */}
        {!isSettings && (
          <aside className={`hidden lg:flex ${isNavCollapsed ? 'w-[50px]' : 'w-72'} flex-shrink-0 flex-col border-r border-emerald-900/60 bg-[#0f1a17] h-full overflow-y-auto`}>
            {isNavCollapsed ? (
              <div className="flex flex-col items-center gap-3 py-4 w-full">
                <Link href="/feed" className="p-2 rounded-lg hover:bg-emerald-900/40" aria-label="Home">
                  <img src="/nav/home_a_drk.png" alt="" className="w-5 h-5" />
                </Link>
                {floorNav.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className={`p-2 rounded-lg ${activeId === item.id ? 'bg-emerald-900/50' : 'hover:bg-emerald-900/40'}`}
                    aria-label={item.label}
                  >
                    <img src={activeId === item.id ? item.icon.active : item.icon.inactive} alt="" className="w-5 h-5" />
                  </Link>
                ))}
                <div className="mt-auto pt-2 flex flex-col items-center gap-3">
                  <Link href="/feed" className="p-2 rounded-lg hover:bg-emerald-900/40 text-emerald-200/70" aria-label="Exit">
                    <img src="/nav/logout_a_drk.png" alt="" className="w-4 h-4" />
                  </Link>
                  <img src="/share/iswi-linc_logo_drk.png" alt="Iswi-Linc" className="w-8 h-auto object-contain opacity-60" />
                </div>
              </div>
            ) : (
              <div className="p-4 space-y-6 w-full">
                <Link href="/feed" className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-emerald-900/40">
                  <Checkbox checked={false} className="relative -top-0.5 w-7 h-7 border-0 custom-checkbox floor-checkbox checkbox-no-bg" />
                  <img src="/nav/home_iw.png" alt="" className="w-5 h-5" />
                  <span>Home</span>
                </Link>
                <div className="space-y-2">
                  <p className="text-xs uppercase text-emerald-200/70 px-3">The Floor</p>
                  {visibleNav.map((item) => {
                    const active = activeId === item.id;
                    return (
                      <Link key={item.id} href={item.href}
                        className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${active ? 'bg-emerald-900/50 text-emerald-50 font-semibold' : 'hover:bg-emerald-900/40'}`}>
                        <Checkbox checked={active} className="relative -top-0.5 w-7 h-7 border-0 custom-checkbox floor-checkbox checkbox-no-bg" />
                        <img src={active ? item.icon.active : item.icon.inactive} alt="" className="w-5 h-5" />
                        <span className="text-sm font-medium">{item.label}</span>
                      </Link>
                    );
                  })}
                  <button onClick={() => setNavExpanded((v) => !v)} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-emerald-200/70 hover:text-emerald-50">
                    {navExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    {navExpanded ? 'Show less' : 'Show more'}
                  </button>
                </div>
                <div className="space-y-2">
                  <p className="text-xs uppercase text-emerald-200/70 px-3">Subscriptions</p>
                  {isSubsLoading ? (
                    <div className="px-3 py-2 text-sm text-emerald-200/60">Loading...</div>
                  ) : visibleSubs.length === 0 ? (
                    <div className="px-3 py-2 text-sm text-emerald-200/60">No subscriptions yet.</div>
                  ) : (
                    visibleSubs.map((channel) => (
                      <Link key={channel.id} href={`/the-floor/channel/${channel.id}`} className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-emerald-900/40 transition-colors">
                        <Avatar src={channel.avatar} name={channel.name} size="sm" />
                        <span className="text-sm font-medium">{channel.name}</span>
                      </Link>
                    ))
                  )}
                  <button onClick={() => setSubsExpanded((v) => !v)} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-emerald-200/70 hover:text-emerald-50">
                    {subsExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    {subsExpanded ? 'Show less' : 'Show more'}
                  </button>
                </div>
                <div className="pt-4 border-t border-emerald-900/70">
                  <Link href="/feed" className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-emerald-900/40 transition-colors text-emerald-200/70">
                    <img src="/nav/logout_a_drk.png" alt="" className="w-4 h-4" /> Exit
                  </Link>
                  <div className="px-3 pt-4">
                    <img src="/share/iswi-linc_logo_drk.png" alt="Iswi-Linc" className="w-full h-auto object-contain opacity-60" />
                  </div>
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Content */}
        <main className="flex-1 min-h-0 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
