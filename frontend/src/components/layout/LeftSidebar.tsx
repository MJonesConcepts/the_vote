'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { PlusCircle, LogIn, LogOut } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { useAppTheme } from '@/lib/appTheme';

interface LeftSidebarProps {
  user: {
    id: string;
    name: string;
    username: string;
    avatar: string;

    // ✅ support both old + new naming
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
}

const navIcons: Record<string, { active: string; inactive: string; darkActive?: string; darkInactive?: string }> = {
  home: { inactive: '/nav/home_i.png', active: '/nav/home_a.png', darkInactive: '/nav/home_iw.png' },
  propositions: { inactive: '/nav/props_i.png', active: '/nav/props_a.png', darkInactive: '/nav/props_iw.png' },
  primers: { inactive: '/nav/primers_i.png', active: '/nav/primers_a.png', darkInactive: '/nav/primers_iw.png' },
  drafts: { inactive: '/nav/primers_i.png', active: '/nav/primers_a.png', darkInactive: '/nav/primers_iw.png' },
  explore: { inactive: '/nav/trend_i.png', active: '/nav/trend_a.png', darkInactive: '/nav/trend_iw.png' },
  the_floor: { inactive: '/nav/video_i.png', active: '/nav/video_a.png', darkInactive: '/nav/video_iw.png' },
  ballot_box: { inactive: '/nav/vote_i.png', active: '/nav/vote_a.png', darkInactive: '/nav/vote_iw.png' },
  associates: { inactive: '/nav/associates_i.png', active: '/nav/associates_a.png', darkInactive: '/nav/associates_iw.png' },
  settings: { inactive: '/nav/settings_i.png', active: '/nav/settings_a.png', darkInactive: '/nav/settings_iw.png' },
  memos: { inactive: '/nav/messaging_i.png', active: '/nav/messaging_a.png', darkInactive: '/nav/messaging_iw.png' },
  search: { inactive: '/nav/search_i.png', active: '/nav/search_a.png', darkInactive: '/nav/search_iw.png' },
  notifications: { inactive: '/nav/notifications_i.png', active: '/nav/notifications_a.png', darkInactive: '/nav/notifications_iw.png' },
};

const navItems = [
  { id: 'home', label: 'Home', href: '/feed' },
  { id: 'explore', label: 'Explore', href: '/feed/explore' },
  { id: 'ballot_box', label: 'Ballot Box', href: '/ballot-box' },
  { id: 'the_floor', label: 'The Floor', href: '/the-floor' },
  { id: 'search', label: 'Search', href: '/search' },
  { id: 'drafts', label: 'Drafts', href: '/drafts' },
  { id: 'propositions', label: 'Propositions', href: '/propositions' },
  { id: 'memos', label: 'Memos', href: '/memos' },
  { id: 'notifications', label: 'Notifications', href: '/notifications' },
  { id: 'associates', label: 'Associates', href: '/associates' },
  { id: 'settings', label: 'Settings', href: '/settings' },
];

export function LeftSidebar({ user, activeNav, onNavChange }: LeftSidebarProps) {
  const router = useRouter();
  const { logout, isAuthenticated } = useAuthStore();
  const { theme } = useAppTheme();
  const isDark = theme === 'dark';

  // ✅ FIX: normalize counts (supports both old + new API shapes)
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

  const handleCreateClick = (e: React.MouseEvent) => {
    if (isAuthenticated) return;
    e.preventDefault();
    router.push('/auth/login');
  };

  const CreateButton = (
    <button
      className={[
        'w-full flex items-center justify-center gap-2 font-medium py-3 px-4 rounded-xl transition-all',
        isAuthenticated
          ? 'bg-primary hover:bg-primary/90 text-primary-foreground hover:shadow-glow'
          : 'bg-muted text-muted-foreground cursor-pointer hover:bg-muted/80',
      ].join(' ')}
      title={isAuthenticated ? 'Create' : 'Login to create'}
    >
      <PlusCircle className="w-5 h-5" />
      <span>Create</span>
    </button>
  );

  return (
    <aside className="hidden lg:flex lg:w-56 flex-shrink-0 h-full overflow-y-auto scrollbar-hide flex-col">
      {/* Logo */}
      <Link href="/feed" className="relative -top-18 flex justify-center mt-1">
        <img alt="The Vote" className="h-50" src="/icons/tv_logo.png" />
      </Link>

      {/* User Profile Card */}
      <Card className="relative -top-40 p-4 mb-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full flex items-center justify-center">
            <img
              alt={user.name}
              className="rounded-full w-12 h-12 object-cover"
              src={user.avatar?.trim() ? user.avatar : '/users/anonymous_orange.png'}
            />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-foreground truncate">{user.name}</p>
            <p className="text-xs text-foreground/60 truncate">{user.username}</p>
          </div>
        </div>

        <div className="grid grid-rows-2 gap-2 text-center pt-3">
          <div className="grid grid-cols-2 gap-3">
            <p className="text-md font-bold text-primary text-left">Following:</p>
            <p className="text-md font-bold text-primary/60">{followingCount}</p>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <p className="text-md font-bold text-accent text-left">Followers:</p>
            <p className="text-md font-bold text-accent/60">{followersCount}</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center pt-3 border-t border-border">
          <div>
            <p className="text-lg font-bold text-primary">{postsCount}</p>
            <p className="text-xs text-foreground/60">Posts</p>
          </div>
          <div>
            <p className="text-lg font-bold text-accent">{draftsCount}</p>
            <p className="text-xs text-foreground/60">Drafts</p>
          </div>
          <div>
            <p className="text-lg font-bold text-primary">{votesCount}</p>
            <p className="text-xs text-foreground/60">Votes</p>
          </div>
        </div>
      </Card>

      {/* Navigation */}
      <div className="relative -top-40 p-3">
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

            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => onNavChange(item.id)}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-muted transition-colors group"
              >
                <Checkbox
                  checked={activeNav === item.id}
                  className="relative -top-1 w-7 h-7 border-0 custom-checkbox checkbox-no-bg"
                />
                {iconSrc ? <img src={iconSrc} alt="" className="w-5 h-5" /> : null}
                <span className="font-medium text-foreground group-hover:text-primary">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Create Button (gray + redirects to login when guest) */}
      <div className="px-4 py-2 -mt-20">
        {isAuthenticated ? (
          <Link href="/create">{CreateButton}</Link>
        ) : (
          <a href="/auth/login" onClick={handleCreateClick}>
            {CreateButton}
          </a>
        )}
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
              <LogOut className="w-5 h-5" />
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
