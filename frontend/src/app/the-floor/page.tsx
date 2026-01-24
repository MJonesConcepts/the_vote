'use client';

import { useEffect, useMemo, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import Link from 'next/link';
import {
  Menu,
  Mic,
  Plus,
  Bell,
  LogOut,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react';

import { Avatar, Button } from '@/components/ui';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuthStore } from '@/store/auth';
import { channels as channelApi, videos as videoApi, type Channel, type Video } from '@/lib/api';

type NavItem = { label: string; href: string };
type Channel = { id: string; name: string; avatar: string };
const floorNav: (NavItem & { id: string; icon: { active: string; inactive: string } })[] = [
  { id: 'history', label: 'History', href: '/the-floor/history', icon: { active: '/nav/history_a.png', inactive: '/nav/history_iw.png' } },
  { id: 'playlists', label: 'Playlists', href: '/the-floor/playlists', icon: { active: '/nav/playlist_a.png', inactive: '/nav/playlist_iw.png' } },
  { id: 'favorites', label: 'Favorites', href: '/the-floor/favorites', icon: { active: '/nav/favorites_a.png', inactive: '/nav/favorites_iw.png' } },
  { id: 'your_videos', label: 'Your videos', href: '/the-floor/your-videos', icon: { active: '/nav/video_a.png', inactive: '/nav/video_iw.png' } },
  { id: 'settings', label: 'Settings', href: '/settings', icon: { active: '/nav/settings_a.png', inactive: '/nav/settings_iw.png' } },
  { id: 'help', label: 'Help', href: '/the-floor/help', icon: { active: '/nav/help_a.png', inactive: '/nav/help_w.png' } },
  { id: 'feedback', label: 'Send feedback', href: '/the-floor/feedback', icon: { active: '/nav/feedback_a.png', inactive: '/nav/feedback_w.png' } },
];

const filters = [
  'All',
  'Government',
  'Community',
  'Education',
  'Environment',
  'Technology',
  'How-to',
];

export default function TheFloorPage() {
  const { user, isAuthenticated } = useAuthStore();
  const [navExpanded, setNavExpanded] = useState(false);
  const [subsExpanded, setSubsExpanded] = useState(false);
  const [activeFilter, setActiveFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [videoItems, setVideoItems] = useState<Video[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [subscriptions, setSubscriptions] = useState<Channel[]>([]);
  const [isSubsLoading, setIsSubsLoading] = useState(false);
  const [headerAvatar, setHeaderAvatar] = useState<string | null>(null);

  const visibleNav = navExpanded ? floorNav : floorNav.slice(0, 5);
  const visibleSubs = subsExpanded ? subscriptions : subscriptions.slice(0, 5);

  useEffect(() => {
    const handle = setTimeout(async () => {
      try {
        setIsLoading(true);
        const res = await videoApi.list({
          q: query.trim() || undefined,
          category: activeFilter === 'All' ? undefined : activeFilter,
          page: 1,
          limit: 40,
        });
        setVideoItems(res.data ?? []);
      } catch (error) {
        console.error('Failed to load videos:', error);
        setVideoItems([]);
      } finally {
        setIsLoading(false);
      }
    }, 250);

    return () => clearTimeout(handle);
  }, [query, activeFilter]);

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

  const formatDuration = (seconds?: number | null) => {
    if (!seconds || !Number.isFinite(seconds)) return null;
    const s = Math.max(0, Math.floor(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${m}:${String(r).padStart(2, '0')}`;
  };

  const displayVideos = useMemo(() => {
    return videoItems.map((video) => {
      const vid = (video as any)?.id ?? (video as any)?._id ?? '';
      const channelId = (video as any)?.channel?.id ?? (video as any)?.channelId ?? '';
      const channelName = video.channel?.name ?? 'Channel';
      const creatorName = video.uploader?.displayName ?? channelName;
      const creatorAvatar = video.channel?.avatar ?? video.uploader?.avatar ?? '';
      const thumbnail =
        video.thumbnailUrl ||
        (video.mediaType?.startsWith('image/') ? video.mediaUrl : '/thumbnails/prop_thumb_1.png');
      return {
        _id: vid,
        channelId,
        ...video,
        channelName,
        creatorName,
        creatorAvatar,
        thumbnail,
        durationLabel: formatDuration(video.durationSeconds),
      };
    });
  }, [videoItems]);

  return (
    <div className="fixed inset-0 flex flex-col bg-[#0c1412] text-slate-100">
      {/* Header */}
      <header className="h-14 border-b border-emerald-900/60 bg-[#111c19]/90 backdrop-blur flex items-center px-4 gap-4">
        <button
          className="p-2 rounded-lg hover:bg-emerald-900/40 lg:hidden"
          onClick={() => setMobileNavOpen((v) => !v)}
          aria-label="Toggle navigation"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <Menu className="w-5 h-5 hidden lg:block text-emerald-200/60" />
          <img src="/icons/tv_logo.png" className="realtive mt-1 h-16" alt="The Vote" />
          <span className="text-lg font-display font-bold text-emerald-50">The Floor</span>
        </div>

        <div className="flex-1 flex items-center justify-center">
          <div className="max-w-xl w-full flex items-center gap-2">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-200/70" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search videos"
                className="w-full pl-9 pr-3 py-2 rounded-full bg-[#0f1a17] border border-emerald-900/70 text-sm text-emerald-50 placeholder:text-emerald-200/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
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
            <Avatar src={headerAvatar} name={user?.displayName || 'User'} size="sm" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-emerald-900/50 border border-emerald-800/60" />
          )}
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <aside
          className={`${
            mobileNavOpen ? 'block' : 'hidden'
          } lg:flex w-72 flex-shrink-0 border-r border-emerald-900/60 bg-[#0f1a17] h-full overflow-y-auto`}
        >
          <div className="p-4 space-y-6 w-full">
            <Link
              href="/the-floor"
              className="flex items-center gap-3 px-3 py-2 rounded-xl bg-emerald-900/50 text-emerald-50 font-semibold"
            >
              <Checkbox
                checked
                className="relative -top-0.5 w-7 h-7 border-0 custom-checkbox floor-checkbox checkbox-no-bg"
              />
              <img src="/nav/home_a.png" alt="" className="w-5 h-5" />
              <span>Home</span>
            </Link>

            <div className="space-y-2">
              <p className="text-xs uppercase text-emerald-200/70 px-3">The Floor</p>
              {visibleNav.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-emerald-900/40 transition-colors"
                >
                  <Checkbox
                    checked={false}
                    className="relative -top-0.5 w-7 h-7 border-0 custom-checkbox floor-checkbox checkbox-no-bg"
                  />
                  <img src={item.icon.inactive} alt="" className="w-5 h-5" />
                  <span className="text-sm font-medium">{item.label}</span>
                </Link>
              ))}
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

        {/* Main */}
        <main className="flex-1 min-w-0 overflow-y-auto">
          <div className="px-6 py-5 space-y-5">
            <div className="flex flex-wrap gap-2">
              {filters.map((filter) => (
                <button
                  key={filter}
                  onClick={() => setActiveFilter(filter)}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                    activeFilter === filter
                      ? 'bg-emerald-500 text-emerald-950'
                      : 'bg-emerald-900/40 text-emerald-50 hover:bg-emerald-900/60'
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>

            {isLoading ? (
              <div className="text-sm text-emerald-200/70">Loading videos...</div>
            ) : displayVideos.length === 0 ? (
              <div className="text-sm text-emerald-200/70">No videos yet.</div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                {displayVideos.map((video: any) => (
                  <div key={video._id || video.id} className="group">
                    <Link href={`/the-floor/watch/${video._id || video.id}`} className="block">
                      <div
                        className="relative aspect-video rounded-xl overflow-hidden bg-emerald-950/60"
                        onMouseEnter={(e) => {
                          const container = e.currentTarget;
                          const vid = container.querySelector("video") as HTMLVideoElement | null;
                          const img = container.querySelector("img") as HTMLImageElement | null;
                          if (!vid) return;
                          const anyVid = vid as any;
                          if (anyVid._previewTimer) window.clearTimeout(anyVid._previewTimer);
                          anyVid._previewTimer = window.setTimeout(() => {
                            if (img) img.style.opacity = "0";
                            vid.style.opacity = "1";
                            vid.currentTime = 0;
                            vid.play().catch(() => undefined);
                          }, 350);
                        }}
                        onMouseLeave={(e) => {
                          const container = e.currentTarget;
                          const vid = container.querySelector("video") as HTMLVideoElement | null;
                          const img = container.querySelector("img") as HTMLImageElement | null;
                          if (!vid) return;
                          const anyVid = vid as any;
                          if (anyVid._previewTimer) window.clearTimeout(anyVid._previewTimer);
                          vid.pause();
                          vid.style.opacity = "0";
                          if (img) img.style.opacity = "1";
                        }}
                      >
                        {video.mediaType?.startsWith('video/') ? (
                          <video
                            src={video.mediaUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="absolute inset-0 w-full h-full object-cover opacity-0 transition-opacity"
                          />
                        ) : null}
                        <img
                          src={video.thumbnail}
                          alt={video.title}
                          className="w-full h-full object-cover transition-all"
                        />
                        {video.durationLabel ? (
                          <span className="absolute bottom-2 right-2 text-xs font-semibold bg-black/80 text-white px-2 py-0.5 rounded">
                            {video.durationLabel}
                          </span>
                        ) : null}
                      </div>
                    </Link>
                    <div className="mt-3 flex gap-3">
                      <Link href={`/the-floor/channel/${video.channelId || video.channel?.id || ''}`} className="flex-shrink-0">
                        <Avatar src={video.creatorAvatar} name={video.creatorName} size="sm" />
                      </Link>
                      <div className="min-w-0">
                        <Link href={`/the-floor/watch/${video._id || video.id}`}>
                          <p className="font-semibold text-emerald-50 leading-snug line-clamp-2">
                            {video.title}
                          </p>
                        </Link>
                        <Link
                          href={`/the-floor/channel/${video.channelId || video.channel?.id || ''}`}
                          className="text-sm text-emerald-200/70 block w-fit"
                        >
                          {video.channelName}
                        </Link>
                        <p className="text-xs text-emerald-200/60">
                          {video.viewCount ?? 0} views •{' '}
                          {formatDistanceToNow(new Date(video.createdAt || Date.now()), {
                            addSuffix: true,
                          })}
                        </p>
                        <p className="text-xs text-emerald-200/50">
                          {video.commentCount ?? 0} comments
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
