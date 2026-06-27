'use client';

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Button, Avatar } from '@/components/ui';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ChevronDown, ChevronUp, LogIn } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { ENABLE_PRESENCE } from '@/lib/flags';
import { useAppTheme } from '@/lib/appTheme';
import { users, type User } from '@/lib/api';

const SelfStatusDot = dynamic(() => import('@/components/presence/SelfStatusDot'), { ssr: false });

interface LeftSidebarProps {
  user: {
    id: string;
    name: string;
    username: string;
    avatar: string;

    // Support both old + new naming
    followers?: number;
    following?: number;
    posts?: number;
    primers?: number;
    drafts?: number;
    propositions?: number;
    votes?: number;

    followersCount?: number;
    followingCount?: number;
    postsCount?: number;
    draftsCount?: number;
    propositionsCount?: number;
    votesCount?: number;
  };
  activeNav: string;
  onNavChange: (v: string) => void;
  unreadNotifications?: number;
}

const navIcons: Record<string, { active: string; inactive: string; darkActive?: string; darkInactive?: string }> = {
  home: { inactive: '/nav/home_i.png', active: '/nav/home_a.png', darkInactive: '/nav/home_iw.png' },
  propositions: { inactive: '/nav/props_i.png', active: '/nav/props_a.png', darkActive: '/nav/props_a_drk.png', darkInactive: '/nav/props_iw.png' },
  primers: { inactive: '/nav/primers_i.png', active: '/nav/primers_a.png', darkActive: '/nav/primers_a_drk.png', darkInactive: '/nav/primers_iw.png' },
  drafts: { inactive: '/nav/primers_i.png', active: '/nav/primers_a.png', darkActive: '/nav/primers_a_drk.png', darkInactive: '/nav/primers_iw.png' },
  explore: { inactive: '/nav/trend_i.png', active: '/nav/trend_a.png', darkInactive: '/nav/trend_iw.png' },
  the_floor: { inactive: '/nav/main_floor_i.png', active: '/nav/main_floor_a.png', darkActive: '/nav/main_floor_a_drk.png', darkInactive: '/nav/main_floor_iw.png' },
  ballot_box: { inactive: '/nav/vote_i.png', active: '/nav/vote_a.png', darkActive: '/nav/vote_iw.png', darkInactive: '/nav/vote_iw.png' },
  associates: { inactive: '/nav/associates_i.png', active: '/nav/associates_a.png', darkActive: '/nav/associates_a_drk.png', darkInactive: '/nav/associates_iw.png' },
  settings: { inactive: '/nav/settings_i.png', active: '/nav/settings_a.png', darkInactive: '/nav/settings_iw.png' },
  memos: { inactive: '/nav/messaging_i.png', active: '/nav/messaging_a.png', darkActive: '/nav/messaging_a_drk.png', darkInactive: '/nav/messaging_iw.png' },
  communities: { inactive: '/nav/communities_i.png', active: '/nav/communities_a.png', darkInactive: '/nav/communities_iw.png' },
  search: { inactive: '/nav/search_i.png', active: '/nav/search_a.png', darkInactive: '/nav/search_iw.png' },
  notifications: { inactive: '/nav/notifications_i.png', active: '/nav/notifications_a.png', darkActive: '/nav/notifications_a_drk.png', darkInactive: '/nav/notifications_iw.png' },
  iswi_linc: { inactive: '/nav/blockchain_i.png', active: '/nav/blockchain_a.png', darkInactive: '/nav/blockchain_iw.png' },
  transparency: { inactive: '/nav/t&c_i.png', active: '/nav/t&c_a.png', darkActive: '/nav/t&c_a_drk.png', darkInactive: '/nav/t&c_iw.png' },
  activity_map: { inactive: '/nav/ram_i.png', active: '/nav/ram_a.png', darkActive: '/nav/ram_a_drk.png', darkInactive: '/nav/ram_iw.png' },
  admin_dash: { inactive: '/nav/admin_i.png', active: '/nav/admin_a.png', darkActive: '/nav/admin_a_drk.png', darkInactive: '/nav/admin_i.png' },
};

const primaryNavItems = [
  { id: 'home', label: 'Home', href: '/feed' },
  { id: 'explore', label: 'Explore', href: '/feed/explore' },
  { id: 'drafts', label: 'Drafts', href: '/drafts' },
  { id: 'propositions', label: 'Propositions', href: '/propositions' },
  { id: 'ballot_box', label: 'Ballot Box', href: '/ballot-box' },
  { id: 'the_floor', label: 'The Floor', href: '/the-floor' },
  { id: 'memos', label: 'Memos', href: '/memos' },
  { id: 'associates', label: 'Associates', href: '/associates' },
  { id: 'communities', label: 'Communities', href: '/communities' },
];

const secondaryNavItems = [
  { id: 'notifications', label: 'Notifications', href: '/notifications' },
  { id: 'primers', label: 'Primers', href: '/primers' },
  { id: 'iswi_linc', label: 'The Chain', href: '/iswi-linc' },
  { id: 'transparency', label: 'Current Policies', href: '/transparency' },
  { id: 'activity_map', label: 'Activity Map', href: 'https://map.iswi.co.za', external: true },
  { id: 'admin_dash', label: 'Dash', href: '/admin-dash', adminOnly: true },
  { id: 'settings', label: 'Settings', href: '/settings' },
];


export function LeftSidebar({
  user,
  activeNav,
  onNavChange,
  unreadNotifications = 0,
}: LeftSidebarProps) {
  const router = useRouter();
  const { logout, isAuthenticated, user: authUser } = useAuthStore();
  const { theme } = useAppTheme();
  const isDark = theme === 'dark';
  const [showMore, setShowMore] = useState(false);
  const [followModalOpen, setFollowModalOpen] = useState(false);
  const [followTab, setFollowTab] = useState<'followers' | 'following'>('followers');
  const [followers, setFollowers] = useState<User[]>([]);
  const [following, setFollowing] = useState<User[]>([]);
  const [followLoading, setFollowLoading] = useState(false);
  const [followError, setFollowError] = useState('');
  const [loadedFollowers, setLoadedFollowers] = useState(false);
  const [loadedFollowing, setLoadedFollowing] = useState(false);
  const visibleSecondaryNavItems = secondaryNavItems.filter((item) => !(item as any).adminOnly || authUser?.role === 'SUPERUSER');

  // Normalize counts (supports both old + new API shapes)
  const followingCount = user.following ?? user.followingCount ?? 0;
  const followersCount = user.followers ?? user.followersCount ?? 0;
  const postsCount = user.posts ?? user.postsCount ?? 0;
  const draftsCount = user.drafts ?? user.draftsCount ?? 0;
  const votesCount = user.votes ?? user.votesCount ?? 0;

  const handleAuthButton = async () => {
    if (!isAuthenticated) {
      router.push('/auth/login');
      return;
    }
    try {
      await Promise.resolve(logout());
    } finally {
      router.push('/auth/login');
    }
  };


  const openFollowModal = (tab: 'followers' | 'following') => {
    if (!isAuthenticated) {
      router.push('/auth/login');
      return;
    }
    setFollowTab(tab);
    setFollowModalOpen(true);
  };

  const loadFollowers = useCallback(async () => {
    if (!user?.id || user.id === 'guest') return;
    setFollowLoading(true);
    setFollowError('');
    try {
      const res = await users.getFollowers(user.id, 1, 100);
      setFollowers(res.data || []);
      setLoadedFollowers(true);
    } catch (e: unknown) {
      setFollowError(e instanceof Error ? e.message : 'Failed to load followers');
    } finally {
      setFollowLoading(false);
    }
  }, [user?.id]);

  const loadFollowing = useCallback(async () => {
    if (!user?.id || user.id === 'guest') return;
    setFollowLoading(true);
    setFollowError('');
    try {
      const res = await users.getFollowing(user.id, 1, 100);
      setFollowing(res.data || []);
      setLoadedFollowing(true);
    } catch (e: unknown) {
      setFollowError(e instanceof Error ? e.message : 'Failed to load following');
    } finally {
      setFollowLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!followModalOpen || !isAuthenticated) return;
    if (followTab === 'followers') {
      if (!loadedFollowers) loadFollowers();
    } else if (!loadedFollowing) {
      loadFollowing();
    }
  }, [
    followModalOpen,
    followTab,
    isAuthenticated,
    loadedFollowers,
    loadedFollowing,
    loadFollowers,
    loadFollowing,
  ]);

  const renderUserRow = (u: User) => (
    <Link
      key={u.id}
      href={`/profile/${encodeURIComponent(u.username)}`}
      className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/60 transition-colors"
      onClick={() => setFollowModalOpen(false)}
    >
      <img
        src={u.avatar?.trim() ? u.avatar : '/users/anonymous_green.png'}
        alt={u.displayName}
        className="w-10 h-10 rounded-full object-cover"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground truncate">{u.displayName}</p>
        <p className="text-xs text-foreground/60 truncate">@{u.username}</p>
      </div>
    </Link>
  );


  return (
    <aside className="hidden lg:flex lg:w-[21rem] flex-shrink-0 h-full overflow-y-auto scrollbar-hide flex-col pt-4">
      {/* Logo */}
      <Link href="/feed" className="flex justify-center mb-4 px-4 -translate-y-[15px]">
        <img alt="Iswi-Linc" className="w-full h-auto object-contain" src={isDark ? '/share/iswi-linc_logo_drk.png' : '/share/iswi-linc_logo.png'} />
      </Link>

      {/* User Profile Card */}
      <Card className="mx-2 p-4 mb-4">
        <div className="flex items-center gap-3">
          <span className="relative inline-block">
            <Avatar userId={user.id} src={user.avatar} name={user.name} size="lg" />
            {ENABLE_PRESENCE && isAuthenticated ? <SelfStatusDot /> : null}
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-foreground truncate">{user.name}</p>
            <p className="text-xs text-foreground/60 truncate">{user.username}</p>
          </div>
        </div>

        <div className="grid grid-rows-2 gap-2 text-center pt-3">
          <button
            type="button"
            onClick={() => openFollowModal('following')}
            className="grid grid-cols-2 gap-3 items-center text-left w-full rounded-lg px-2 py-1 hover:bg-muted/60 transition-colors"
          >
            <p className="text-md font-bold text-[#3C6F4D]">Following:</p>
            <p className="text-md font-bold text-[#3C6F4D] text-right">{followingCount}</p>
          </button>
          <button
            type="button"
            onClick={() => openFollowModal('followers')}
            className="grid grid-cols-2 gap-3 items-center text-left w-full rounded-lg px-2 py-1 hover:bg-muted/60 transition-colors"
          >
            <p className="text-md font-bold text-accent">Followers:</p>
            <p className="text-md font-bold text-accent/60 text-right">{followersCount}</p>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center pt-3 border-t border-border">
          <div>
            <p className="text-lg font-bold text-[#3C6F4D]">{postsCount}</p>
            <p className="text-xs text-foreground/60">Posts</p>
          </div>
          <div>
            <p className="text-lg font-bold text-accent">{draftsCount}</p>
            <p className="text-xs text-foreground/60">Drafts</p>
          </div>
          <div>
            <p className="text-lg font-bold text-[#3C6F4D]">{votesCount}</p>
            <p className="text-xs text-foreground/60">Votes</p>
          </div>
        </div>
      </Card>

      <Dialog open={followModalOpen} onOpenChange={setFollowModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Connections</DialogTitle>
          </DialogHeader>

          <Tabs value={followTab} onValueChange={(v) => setFollowTab(v as 'followers' | 'following')}>
            <TabsList className="grid grid-cols-2 w-full">
              <TabsTrigger value="followers">Followers</TabsTrigger>
              <TabsTrigger value="following">Following</TabsTrigger>
            </TabsList>

            <div className="pt-3">
              {followError && (
                <div className="mb-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-2">
                  {followError}
                </div>
              )}

              {followLoading && (
                <div className="text-sm text-muted-foreground">Loading...</div>
              )}
            </div>

            <TabsContent value="followers" className="mt-0">
              {!followLoading && followers.length === 0 ? (
                <div className="text-sm text-muted-foreground py-6 text-center">
                  No followers yet.
                </div>
              ) : (
                <div className="max-h-[50vh] overflow-y-auto space-y-1">
                  {followers.map(renderUserRow)}
                </div>
              )}
            </TabsContent>

            <TabsContent value="following" className="mt-0">
              {!followLoading && following.length === 0 ? (
                <div className="text-sm text-muted-foreground py-6 text-center">
                  Not following anyone yet.
                </div>
              ) : (
                <div className="max-h-[50vh] overflow-y-auto space-y-1">
                  {following.map(renderUserRow)}
                </div>
              )}
            </TabsContent>
          </Tabs>

          <div className="pt-3">
            <Button variant="secondary" className="w-full" onClick={() => setFollowModalOpen(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Navigation */}
      <div className="p-3 flex-1">
        <nav className="flex flex-col gap-2">
          {(showMore ? [...primaryNavItems, ...visibleSecondaryNavItems] : primaryNavItems).map((item) => {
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
                onClick={() => onNavChange(item.id)}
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
                {item.id === 'notifications' && unreadNotifications > 0 ? (
                  <span className="ml-auto min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] leading-[18px] font-semibold text-center">
                    {unreadNotifications > 99 ? '99+' : unreadNotifications}
                  </span>
                ) : null}
              </Link>
            );
          })}
          {/* Show more / less toggle */}
          <button
            onClick={() => setShowMore((v) => !v)}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
          >
            <span className="w-7 h-7 flex items-center justify-center">
              {showMore ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
            <span className="font-medium text-sm">{showMore ? 'Show less' : 'Show more'}</span>
          </button>
        </nav>
      </div>

      {/* Auth Button (PRIMARY when guest) */}
      <div className="px-4 py-4 border-t border-border mt-2">
        <button
          onClick={handleAuthButton}
          className={[
            'flex items-center gap-3 px-4 py-3 rounded-xl w-full transition-all',
            isAuthenticated
              ? 'text-muted-foreground hover:bg-destructive/10 hover:text-destructive'
              : 'bg-primary text-primary-foreground hover:bg-primary/90',
          ].join(' ')}
        >
          {isAuthenticated ? (
            <>
              <img src={isDark ? '/nav/logout_a_drk.png' : '/nav/logout_a.png'} alt="" className="w-5 h-5" />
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
    </aside>
  );
}

export default LeftSidebar;
