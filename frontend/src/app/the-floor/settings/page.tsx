'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Menu,
  X,
  Mic,
  Plus,
  Bell,
  LogOut,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

import { Avatar, Button, Card } from '@/components/ui';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuthStore } from '@/store/auth';
import { channels as channelApi, type Channel as ApiChannel } from '@/lib/api';

type NavItem = { id: string; label: string; href: string; icon: { active: string; inactive: string } };
const floorNav: NavItem[] = [
  { id: 'history', label: 'History', href: '/the-floor/history', icon: { active: '/nav/history_a.png', inactive: '/nav/history_iw.png' } },
  { id: 'playlists', label: 'Playlists', href: '/the-floor/playlists', icon: { active: '/nav/playlist_a.png', inactive: '/nav/playlist_iw.png' } },
  { id: 'favorites', label: 'Favorites', href: '/the-floor/favorites', icon: { active: '/nav/favorites_a.png', inactive: '/nav/favorites_iw.png' } },
  { id: 'your_videos', label: 'Your videos', href: '/the-floor/your-videos', icon: { active: '/nav/video_a.png', inactive: '/nav/video_iw.png' } },
  { id: 'settings', label: 'Settings', href: '/the-floor/settings', icon: { active: '/nav/settings_a.png', inactive: '/nav/settings_iw.png' } },
  { id: 'help', label: 'Help', href: '/the-floor/help', icon: { active: '/nav/help_a.png', inactive: '/nav/help_w.png' } },
  { id: 'feedback', label: 'Send feedback', href: '/the-floor/feedback', icon: { active: '/nav/feedback_a.png', inactive: '/nav/feedback_w.png' } },
];

type SettingsTab = 'account' | 'notifications' | 'performance' | 'privacy' | 'billing';
const settingsTabs: { id: SettingsTab; label: string }[] = [
  { id: 'account', label: 'Account' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'performance', label: 'Performance' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'billing', label: 'Billing' },
];

export default function TheFloorSettingsPage() {
  const { user, isAuthenticated } = useAuthStore();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [navExpanded, setNavExpanded] = useState(false);
  const [subsExpanded, setSubsExpanded] = useState(false);
  const [subscriptions, setSubscriptions] = useState<ApiChannel[]>([]);
  const [isSubsLoading, setIsSubsLoading] = useState(false);
  const [headerAvatar, setHeaderAvatar] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>('account');

  const visibleNav = navExpanded ? floorNav : floorNav.slice(0, 5);
  const visibleSubs = subsExpanded ? subscriptions : subscriptions.slice(0, 5);

  useEffect(() => {
    setHeaderAvatar(user?.avatar || null);
  }, [user?.avatar]);

  useEffect(() => {
    const loadSubs = async () => {
      if (!isAuthenticated) {
        setSubscriptions([]);
        return;
      }
      try {
        setIsSubsLoading(true);
        const res = await channelApi.subscriptions(50);
        setSubscriptions(res.data ?? []);
      } catch (error) {
        console.error('Failed to load subscriptions:', error);
        setSubscriptions([]);
      } finally {
        setIsSubsLoading(false);
      }
    };

    loadSubs();
  }, [isAuthenticated]);

  const activeTabLabel = useMemo(() => {
    return settingsTabs.find((tab) => tab.id === activeTab)?.label ?? 'Account';
  }, [activeTab]);

  return (
    <div className="fixed inset-0 flex flex-col bg-[#0c1412] text-emerald-50">
      {/* Header */}
      <header className="h-14 border-b border-emerald-900/60 bg-[#111c19]/90 backdrop-blur flex items-center px-4 gap-4">
        <button
          className="p-2 rounded-lg hover:bg-emerald-900/40"
          onClick={() => setMobileNavOpen((v) => !v)}
          aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'}
        >
          {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
        <div className="flex items-center gap-2">
          <Link href="/feed" aria-label="Back to home feed">
            <img src="/icons/tv_logo.png" className="h-12 w-12 object-contain shrink-0" alt="The Vote" />
          </Link>
          <Link href="/the-floor" className="text-sm sm:text-base font-display font-bold text-emerald-50">
            The Floor
          </Link>
        </div>

        <div className="flex-1 flex items-center justify-center">
          <div className="max-w-xl w-full flex items-center gap-2">
            <div className="flex-1 relative">
              <input
                placeholder="Search settings"
                className="w-full pl-4 pr-3 py-2 rounded-full bg-[#0f1a17] border border-emerald-900/70 text-sm text-emerald-50 placeholder:text-emerald-200/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>
            <button className="w-10 h-10 rounded-full bg-emerald-900/40 hover:bg-emerald-900/60 flex items-center justify-center">
              <Mic className="w-5 h-5 text-emerald-100/80" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link href="/the-floor/upload" className="hidden sm:flex">
            <Button size="sm" className="gap-2 bg-emerald-500 text-emerald-950 hover:bg-emerald-400">
              <Plus className="w-4 h-4" />
              Create
            </Button>
          </Link>
          <button className="p-2 rounded-full hover:bg-emerald-900/50">
            <Bell className="w-5 h-5" />
          </button>
          {headerAvatar ? (
            <Avatar src={headerAvatar} name={user?.displayName || 'User'} size="sm" className="h-12 w-12" />
          ) : (
            <div className="w-12 h-12 rounded-full bg-emerald-900/50 border border-emerald-800/60" />
          )}
        </div>
      </header>

      {/* Overlay Main Sidebar */}
      {mobileNavOpen ? (
        <div className="fixed inset-x-0 top-14 bottom-0 z-40">
          <button
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
          />
          <aside className="absolute left-0 top-0 h-full w-72 bg-[#0f1a17] border-r border-emerald-900/60 overflow-y-auto">
            <div className="p-4 space-y-6 w-full">
              <Link
                href="/the-floor"
                className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-emerald-900/40"
              >
                <Checkbox
                  checked={false}
                  className="relative -top-0.5 w-7 h-7 border-0 custom-checkbox floor-checkbox checkbox-no-bg"
                />
                <img src="/nav/home_a.png" alt="" className="w-5 h-5" />
                <span>Home</span>
              </Link>

              <div className="space-y-2">
                <p className="text-xs uppercase text-emerald-200/70 px-3">The Floor</p>
                {visibleNav.map((item) => {
                  const isActive = item.id === 'settings';
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                        isActive ? 'bg-emerald-900/50 text-emerald-50 font-semibold' : 'hover:bg-emerald-900/40'
                      }`}
                    >
                      <Checkbox
                        checked={isActive}
                        className="relative -top-0.5 w-7 h-7 border-0 custom-checkbox floor-checkbox checkbox-no-bg"
                      />
                      <img src={isActive ? item.icon.active : item.icon.inactive} alt="" className="w-5 h-5" />
                      <span className="text-sm font-medium">{item.label}</span>
                    </Link>
                  );
                })}
                <button
                  onClick={() => setNavExpanded((v) => !v)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-emerald-200/70 hover:text-emerald-50"
                >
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
                    <Link
                      key={channel.id}
                      href={`/the-floor/channel/${channel.id}`}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-emerald-900/40 transition-colors"
                    >
                      <Avatar src={channel.avatar} name={channel.name} size="sm" />
                      <span className="text-sm font-medium">{channel.name}</span>
                    </Link>
                  ))
                )}
                <button
                  onClick={() => setSubsExpanded((v) => !v)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-emerald-200/70 hover:text-emerald-50"
                >
                  {subsExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  {subsExpanded ? 'Show less' : 'Show more'}
                </button>
              </div>

              <div className="pt-4 border-t border-emerald-900/70">
                <Link
                  href="/feed"
                  className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-emerald-900/40 transition-colors text-emerald-200/70"
                >
                  <LogOut className="w-4 h-4" />
                  Exit
                </Link>
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      <div className="flex flex-1 min-h-0">
        {/* Settings Sidebar */}
        <aside className="w-72 flex-shrink-0 border-r border-emerald-900/60 bg-[#0f1a17] h-full overflow-y-auto">
          <div className="p-5 space-y-4">
            <div className="text-xs uppercase text-emerald-200/70">Settings</div>
            <div className="space-y-1">
              {settingsTabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                    activeTab === tab.id
                      ? 'bg-emerald-900/50 text-emerald-50 font-semibold'
                      : 'text-emerald-200/70 hover:text-emerald-50 hover:bg-emerald-900/40'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Content */}
        <main className="flex-1 min-w-0 overflow-y-auto">
          <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
            <div>
              <h1 className="text-2xl font-display font-bold">{activeTabLabel}</h1>
              <p className="text-emerald-200/70 text-sm">
                Manage your The Floor settings.
              </p>
            </div>

            {activeTab === 'account' && (
              <div className="space-y-4">
                <Card className="bg-[#0f1a17] border-emerald-900/70">
                  <h2 className="text-lg font-semibold mb-2">Account details</h2>
                  <p className="text-sm text-emerald-200/70">
                    Update your account info, security, and profile visibility.
                  </p>
                </Card>
                <Card className="bg-[#0f1a17] border-emerald-900/70">
                  <h3 className="text-base font-semibold mb-2">Sign-in & security</h3>
                  <p className="text-sm text-emerald-200/70">
                    Manage password, recovery, and connected devices.
                  </p>
                </Card>
              </div>
            )}

            {activeTab === 'notifications' && (
              <Card className="bg-[#0f1a17] border-emerald-900/70">
                <h2 className="text-lg font-semibold mb-2">Notification preferences</h2>
                <p className="text-sm text-emerald-200/70">
                  Control how and when The Floor notifies you.
                </p>
              </Card>
            )}

            {activeTab === 'performance' && (
              <Card className="bg-[#0f1a17] border-emerald-900/70">
                <h2 className="text-lg font-semibold mb-2">Performance</h2>
                <p className="text-sm text-emerald-200/70">
                  Optimize playback quality and data usage.
                </p>
              </Card>
            )}

            {activeTab === 'privacy' && (
              <Card className="bg-[#0f1a17] border-emerald-900/70">
                <h2 className="text-lg font-semibold mb-2">Privacy</h2>
                <p className="text-sm text-emerald-200/70">
                  Manage visibility, comments, and data controls.
                </p>
              </Card>
            )}

            {activeTab === 'billing' && (
              <Card className="bg-[#0f1a17] border-emerald-900/70">
                <h2 className="text-lg font-semibold mb-2">Billing</h2>
                <p className="text-sm text-emerald-200/70">
                  View plans, invoices, and payment methods.
                </p>
              </Card>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
