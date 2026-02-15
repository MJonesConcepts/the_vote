'use client';

import { useEffect, useMemo, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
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
  Search,
  MoreVertical,
  Share2,
} from 'lucide-react';

import { Avatar, Button } from '@/components/ui';
import ShareDialog from '@/components/share/ShareDialog';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuthStore } from '@/store/auth';
import {
  channels as channelApi,
  videos as videoApi,
  playlists as playlistApi,
  type Channel as ApiChannel,
  type Video,
  type Playlist,
} from '@/lib/api';
import { readFloorHistory } from '@/lib/floorHistory';

type NavItem = { label: string; href: string };
const floorNav: (NavItem & { id: string; icon: { active: string; inactive: string } })[] = [
  { id: 'history', label: 'History', href: '/the-floor/history', icon: { active: '/nav/history_a.png', inactive: '/nav/history_iw.png' } },
  { id: 'playlists', label: 'Playlists', href: '/the-floor/playlists', icon: { active: '/nav/playlist_a.png', inactive: '/nav/playlist_iw.png' } },
  { id: 'favorites', label: 'Favorites', href: '/the-floor/favorites', icon: { active: '/nav/favorites_a.png', inactive: '/nav/favorites_iw.png' } },
  { id: 'your_videos', label: 'Your videos', href: '/the-floor/your-videos', icon: { active: '/nav/video_a.png', inactive: '/nav/video_iw.png' } },
  { id: 'settings', label: 'Settings', href: '/the-floor/settings', icon: { active: '/nav/settings_a.png', inactive: '/nav/settings_iw.png' } },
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

const MAX_HISTORY_FETCH = 50;

export default function TheFloorView({ mode = 'home' }: { mode?: 'home' | 'history' | 'my-videos' | 'playlists' | 'favorites' }) {
  const { user, isAuthenticated } = useAuthStore();
  const isHistory = mode === 'history';
  const isMyVideos = mode === 'my-videos';
  const isPlaylistsPage = mode === 'playlists';
  const isFavorites = mode === 'favorites';

  const [navExpanded, setNavExpanded] = useState(false);
  const [subsExpanded, setSubsExpanded] = useState(false);
  const [activeFilter, setActiveFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isNavCollapsed, setIsNavCollapsed] = useState(false);
  const [videoItems, setVideoItems] = useState<Video[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [isPlaylistsLoading, setIsPlaylistsLoading] = useState(false);
  const [subscriptions, setSubscriptions] = useState<ApiChannel[]>([]);
  const [isSubsLoading, setIsSubsLoading] = useState(false);
  const [headerAvatar, setHeaderAvatar] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<{ title: string; url: string } | null>(null);
  const [durationOverrides, setDurationOverrides] = useState<Record<string, string>>({});

  const visibleNav = navExpanded ? floorNav : floorNav.slice(0, 5);
  const visibleSubs = subsExpanded ? subscriptions : subscriptions.slice(0, 5);

  useEffect(() => {
    if (isHistory || isMyVideos || isFavorites) return;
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
  }, [query, activeFilter, isHistory, isMyVideos, isFavorites]);

  useEffect(() => {
    if (!isHistory) return;
    const load = async () => {
      const entries = readFloorHistory(user?.id);
      const ids = entries.map((entry) => entry.id).slice(0, MAX_HISTORY_FETCH);
      if (ids.length === 0) {
        setVideoItems([]);
        return;
      }
      try {
        setIsLoading(true);
        const results = await Promise.all(
          ids.map((id) =>
            videoApi
              .getById(id)
              .then((res) => res.data)
              .catch(() => null)
          )
        );
        const byId = new Map<string, Video>();
        results.forEach((video) => {
          if (!video) return;
          const vid = (video as any)?.id ?? (video as any)?._id ?? '';
          if (vid) byId.set(String(vid), video);
        });
        const ordered = ids.map((id) => byId.get(id)).filter(Boolean) as Video[];
        setVideoItems(ordered);
      } catch (error) {
        console.error('Failed to load history videos:', error);
        setVideoItems([]);
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [isHistory, user?.id]);

  useEffect(() => {
    if (!isMyVideos) return;
    const load = async () => {
      if (!isAuthenticated) {
        setVideoItems([]);
        return;
      }
      try {
        setIsLoading(true);
        const res = await channelApi.my();
        const myChannels = res.data ?? [];
        if (myChannels.length === 0) {
          setVideoItems([]);
          return;
        }
        const results = await Promise.all(
          myChannels.map((channel) =>
            channelApi
              .getVideos(channel.id, 1, 200)
              .then((videosRes) => videosRes.data ?? [])
              .catch(() => [])
          )
        );
        const merged = results.flat();
        const unique = new Map<string, Video>();
        merged.forEach((video) => {
          const vid = (video as any)?.id ?? (video as any)?._id ?? '';
          if (!vid) return;
          unique.set(String(vid), video);
        });
        const ordered = Array.from(unique.values()).sort((a, b) => {
          const at = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const bt = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return bt - at;
        });
        setVideoItems(ordered);
      } catch (error) {
        console.error('Failed to load my videos:', error);
        setVideoItems([]);
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [isMyVideos, isAuthenticated]);

  useEffect(() => {
    if (!isFavorites) return;
    const load = async () => {
      if (!isAuthenticated) {
        setVideoItems([]);
        return;
      }
      try {
        setIsLoading(true);
        const [favoritesRes, channelsRes] = await Promise.all([
          videoApi.listFavorites(),
          channelApi.my(),
        ]);
        const favorites = favoritesRes.data ?? [];
        const myChannels = channelsRes.data ?? [];
        const myVideosResults = await Promise.all(
          myChannels.map((channel) =>
            channelApi
              .getVideos(channel.id, 1, 200)
              .then((videosRes) => videosRes.data ?? [])
              .catch(() => [])
          )
        );
        const myVideos = myVideosResults.flat();
        const unique = new Map<string, Video>();
        [...favorites, ...myVideos].forEach((video) => {
          const vid = (video as any)?.id ?? (video as any)?._id ?? '';
          if (!vid) return;
          unique.set(String(vid), video);
        });
        const ordered = Array.from(unique.values()).sort((a, b) => {
          const at = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const bt = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return bt - at;
        });
        setVideoItems(ordered);
      } catch (error) {
        console.error('Failed to load favorites:', error);
        setVideoItems([]);
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [isFavorites, isAuthenticated]);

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

  useEffect(() => {
    if (isHistory || isMyVideos || isFavorites) return;
    const loadPlaylists = async () => {
      try {
        setIsPlaylistsLoading(true);
        let combined: Playlist[] = [];

        if (isPlaylistsPage) {
          const publicRes = await playlistApi.listPublic();
          combined = publicRes.data ?? [];

          if (isAuthenticated) {
            const mineRes = await playlistApi.listMine();
            const mine = mineRes.data ?? [];
            const byId = new Map<string, Playlist>();
            [...mine, ...combined].forEach((p) => {
              if (p?.id) byId.set(p.id, p);
            });
            combined = Array.from(byId.values());
          }
        } else if (isAuthenticated) {
          const mineRes = await playlistApi.listMine();
          combined = mineRes.data ?? [];
        }

        setPlaylists(combined);
      } catch (error) {
        console.error('Failed to load playlists:', error);
        setPlaylists([]);
      } finally {
        setIsPlaylistsLoading(false);
      }
    };

    loadPlaylists();
  }, [isAuthenticated, isHistory, isMyVideos, isFavorites, isPlaylistsPage, user?.id]);

  const formatDuration = (seconds?: number | null) => {
    if (seconds == null || !Number.isFinite(seconds)) return null;
    const s = Math.max(0, Math.floor(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${m}:${String(r).padStart(2, '0')}`;
  };

  const displayVideos = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = videoItems.filter((video) => {
      if (activeFilter !== 'All' && video.category !== activeFilter) return false;
      if (!normalizedQuery) return true;
      const title = video.title?.toLowerCase() ?? '';
      const channelName = video.channel?.name?.toLowerCase() ?? '';
      const creatorName = video.uploader?.displayName?.toLowerCase() ?? '';
      return title.includes(normalizedQuery) || channelName.includes(normalizedQuery) || creatorName.includes(normalizedQuery);
    });

    return filtered.map((video) => {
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
        ...video,
        channelId,
        channelName,
        creatorName,
        creatorAvatar,
        thumbnail,
        durationLabel: formatDuration(video.durationSeconds) ?? durationOverrides[String(vid)] ?? null,
      };
    });
  }, [videoItems, query, activeFilter, durationOverrides]);

  const playlistCards = useMemo(() => {
    if (isHistory || isMyVideos || isFavorites) return [];
    return playlists.map((playlist) => {
      const cover =
        playlist.coverVideo?.thumbnailUrl ||
        (playlist.coverVideo?.mediaType?.startsWith('image/')
          ? playlist.coverVideo?.mediaUrl
          : null) ||
        '/thumbnails/prop_thumb_2.png';
      return {
        _id: playlist.id,
        type: 'playlist' as const,
        title: playlist.title,
        itemsCount: playlist.itemsCount ?? playlist.items?.length ?? 0,
        cover,
      };
    });
  }, [playlists, isHistory, isMyVideos, isFavorites]);

  const emptyMessage = isHistory
    ? 'No history yet.'
    : isMyVideos
      ? 'No videos yet.'
      : isPlaylistsPage
        ? 'No playlists yet.'
        : isFavorites
          ? 'No favorites yet.'
          : 'No videos yet.';

  const openShareForVideo = (item: Video) => {
    const id = (item as any)?._id ?? item?.id;
    if (!id) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const url = `${origin}/the-floor/watch/${encodeURIComponent(String(id))}`;
    setShareTarget({ title: item.title || 'Video', url });
    setShareOpen(true);
  };

  const handleToggleFavorite = async (video: Video) => {
    if (!isAuthenticated) return;
    const vid = (video as any)?.id ?? (video as any)?._id ?? '';
    if (!vid) return;
    try {
      if (video.hasFavorited) {
        await videoApi.removeFavorite(vid);
      } else {
        await videoApi.favorite(vid);
      }
      setVideoItems((prev) =>
        prev.map((v) => {
          const vId = (v as any)?.id ?? (v as any)?._id ?? '';
          if (String(vId) !== String(vid)) return v;
          return { ...v, hasFavorited: !v.hasFavorited };
        })
      );
    } catch (error) {
      console.error('Failed to update favorite:', error);
    } finally {
      setOpenMenuId(null);
    }
  };

  return (
    <div className="fixed inset-0 flex flex-col bg-[#0c1412] text-slate-100">
      {/* Header */}
      <header className="border-b border-emerald-900/60 bg-[#111c19]/90 backdrop-blur">
        <div className="h-14 flex items-center justify-between px-4 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="p-2 rounded-lg hover:bg-emerald-900/40 lg:hidden"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              className="hidden lg:inline-flex p-2 rounded-lg hover:bg-emerald-900/40"
              onClick={() => setIsNavCollapsed((v) => !v)}
              aria-label={isNavCollapsed ? 'Expand navigation' : 'Collapse navigation'}
            >
              {isNavCollapsed ? <Menu className="w-5 h-5" /> : <X className="w-5 h-5" />}
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <Link href="/feed" aria-label="Back to home feed" className="h-12 w-12 flex items-center justify-center shrink-0">
                <img src="/icons/tv_logo.png" className="h-12 w-12 object-contain" alt="The Vote" />
              </Link>
              <Link
                href="/the-floor"
                className="h-12 flex items-center text-lg sm:text-base font-display font-bold leading-none text-emerald-50 truncate"
              >
                The Floor
              </Link>
            </div>
          </div>

          <div className="hidden lg:flex flex-1 items-center justify-center px-3">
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

          <div className="flex items-center gap-2 shrink-0">
          {isPlaylistsPage ? (
            <Link href="/the-floor/playlists/create" className="hidden sm:flex">
              <Button size="sm" className="gap-2 bg-emerald-500 text-emerald-950 hover:bg-emerald-400">
                <Plus className="w-4 h-4" />
                Create playlist
              </Button>
            </Link>
          ) : (
            <Link href="/the-floor/upload" className="hidden sm:flex">
              <Button size="sm" className="gap-2 bg-emerald-500 text-emerald-950 hover:bg-emerald-400">
                <Plus className="w-4 h-4" />
                Create
              </Button>
            </Link>
          )}
          <button className="h-12 w-12 rounded-full hover:bg-emerald-900/50 flex items-center justify-center">
            <Bell className="w-5 h-5" />
          </button>
          <Avatar src={headerAvatar} name={user?.displayName || 'User'} size="sm" className="h-12 w-12" />
          </div>
        </div>

        {/* Mobile: search row under header */}
        <div className="lg:hidden px-4 pb-3">
          <div className="flex items-center gap-2">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-200/70" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search videos"
                className="w-full pl-9 pr-3 py-2 rounded-full bg-[#0f1a17] border border-emerald-900/70 text-sm text-emerald-50 placeholder:text-emerald-200/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>
            <button
              type="button"
              className="h-10 w-10 rounded-full bg-emerald-900/40 hover:bg-emerald-900/60 flex items-center justify-center shrink-0"
              aria-label="Voice search"
            >
              <Mic className="w-5 h-5 text-emerald-100/80" />
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <aside
          className={`${
            mobileNavOpen ? 'block' : 'hidden'
          } lg:flex ${isNavCollapsed ? 'w-[50px]' : 'w-72'} flex-shrink-0 border-r border-emerald-900/60 bg-[#0f1a17] h-full overflow-y-auto`}
        >
          {isNavCollapsed ? (
            <div className="flex flex-col items-center gap-3 py-4 w-full">
              <Link
                href="/the-floor"
                className={`p-2 rounded-lg ${
                  isHistory ? 'hover:bg-emerald-900/40' : 'bg-emerald-900/50 text-emerald-50'
                }`}
                aria-label="Home"
              >
                <img src="/nav/home_a.png" alt="" className="w-5 h-5" />
              </Link>
              {floorNav.map((item) => {
                const isActive =
                  (isHistory && item.id === 'history') ||
                  (isMyVideos && item.id === 'your_videos') ||
                  (isPlaylistsPage && item.id === 'playlists') ||
                  (isFavorites && item.id === 'favorites') ||
                  item.id === 'settings';
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className={`p-2 rounded-lg ${isActive ? 'bg-emerald-900/50' : 'hover:bg-emerald-900/40'}`}
                    aria-label={item.label}
                  >
                    <img src={isActive ? item.icon.active : item.icon.inactive} alt="" className="w-5 h-5" />
                  </Link>
                );
              })}
              <div className="mt-auto pt-2">
                <Link
                  href="/feed"
                  className="p-2 rounded-lg hover:bg-emerald-900/40 text-emerald-200/70"
                  aria-label="Exit"
                >
                  <LogOut className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-6 w-full">
              <Link
                href="/the-floor"
                className={`flex items-center gap-3 px-3 py-2 rounded-xl ${
                  isHistory ? 'hover:bg-emerald-900/40' : 'bg-emerald-900/50 text-emerald-50 font-semibold'
                }`}
              >
                <Checkbox
                  checked={!isHistory}
                  className="relative -top-0.5 w-7 h-7 border-0 custom-checkbox floor-checkbox checkbox-no-bg"
                />
                <img src="/nav/home_a.png" alt="" className="w-5 h-5" />
                <span>Home</span>
              </Link>

              <div className="space-y-2">
                <p className="text-xs uppercase text-emerald-200/70 px-3">The Floor</p>
                {visibleNav.map((item) => {
                  const isActive =
                    (isHistory && item.id === 'history') ||
                    (isMyVideos && item.id === 'your_videos') ||
                    (isPlaylistsPage && item.id === 'playlists') ||
                    (isFavorites && item.id === 'favorites');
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
          )}
        </aside>

        {/* Main */}
        <main className="flex-1 min-w-0 overflow-y-auto">
          <div className="px-6 py-5 space-y-5">
            {!isPlaylistsPage && (
              <div className="flex gap-2 overflow-x-auto whitespace-nowrap pb-1 -mx-6 px-6">
                {filters.map((filter) => (
                  <button
                    key={filter}
                    onClick={() => setActiveFilter(filter)}
                    className={`px-4 py-2 rounded-full text-sm font-medium transition-colors shrink-0 ${
                      activeFilter === filter
                        ? 'bg-emerald-500 text-emerald-950'
                        : 'bg-emerald-900/40 text-emerald-50 hover:bg-emerald-900/60'
                    }`}
                  >
                    {filter}
                  </button>
                ))}
              </div>
            )}

            {isLoading || isPlaylistsLoading ? (
              <div className="text-sm text-emerald-200/70">Loading...</div>
            ) : (isHistory || isMyVideos || isFavorites) && displayVideos.length === 0 ? (
              <div className="text-sm text-emerald-200/70">{emptyMessage}</div>
            ) : isPlaylistsPage && playlistCards.length === 0 ? (
              <div className="text-sm text-emerald-200/70">{emptyMessage}</div>
            ) : !isHistory && !isMyVideos && !isPlaylistsPage && !isFavorites && playlistCards.length === 0 && displayVideos.length === 0 ? (
              <div className="text-sm text-emerald-200/70">No videos or playlists yet.</div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                {(isPlaylistsPage
                  ? playlistCards
                  : (!isHistory && !isMyVideos && !isFavorites ? [...playlistCards, ...displayVideos] : displayVideos)
                ).map((item: any) =>
                  item.type === 'playlist' ? (
                    <div key={`playlist-${item._id}`} className="group">
                      <Link href={`/the-floor/playlists/${item._id}`} className="block">
                        <div className="relative aspect-video rounded-xl overflow-hidden bg-emerald-950/60">
                          <img
                            src={item.cover}
                            alt={item.title}
                            className="w-full h-full object-cover transition-all"
                          />
                          <span className="absolute bottom-2 right-2 text-xs font-semibold bg-black/80 text-white px-2 py-0.5 rounded">
                            {item.itemsCount} videos
                          </span>
                          <span className="absolute top-2 left-2 text-xs font-semibold bg-emerald-500/90 text-emerald-950 px-2 py-0.5 rounded">
                            Playlist
                          </span>
                        </div>
                      </Link>
                      <div className="mt-3">
                        <Link href={`/the-floor/playlists/${item._id}`}>
                          <p className="font-semibold text-emerald-50 leading-snug line-clamp-2">
                            {item.title}
                          </p>
                        </Link>
                        <p className="text-xs text-emerald-200/60">{item.itemsCount} videos</p>
                      </div>
                    </div>
                  ) : (
                    <div key={item._id || item.id} className="group">
                    <Link href={`/the-floor/watch/${item._id || item.id}`} className="block">
                      <div
                        className="relative aspect-video rounded-xl overflow-hidden bg-emerald-950/60"
                        onMouseEnter={(e) => {
                          const container = e.currentTarget;
                          const vid = container.querySelector('video') as HTMLVideoElement | null;
                          const img = container.querySelector('img') as HTMLImageElement | null;
                          if (!vid) return;
                          const anyVid = vid as any;
                          if (anyVid._previewTimer) window.clearTimeout(anyVid._previewTimer);
                          anyVid._previewTimer = window.setTimeout(() => {
                            if (img) img.style.opacity = '0';
                            vid.style.opacity = '1';
                            vid.currentTime = 0;
                            vid.play().catch(() => undefined);
                          }, 350);
                        }}
                        onMouseLeave={(e) => {
                          const container = e.currentTarget;
                          const vid = container.querySelector('video') as HTMLVideoElement | null;
                          const img = container.querySelector('img') as HTMLImageElement | null;
                          if (!vid) return;
                          const anyVid = vid as any;
                          if (anyVid._previewTimer) window.clearTimeout(anyVid._previewTimer);
                          vid.pause();
                          vid.style.opacity = '0';
                          if (img) img.style.opacity = '1';
                        }}
                      >
                        {item.mediaType?.startsWith('video/') ? (
                          <video
                            src={item.mediaUrl}
                            muted
                            playsInline
                            preload="metadata"
                            onLoadedMetadata={(event) => {
                              const id = String(item._id || item.id || '');
                              if (!id || item.durationLabel) return;
                              const label = formatDuration(event.currentTarget.duration);
                              if (!label) return;
                              setDurationOverrides((prev) => (prev[id] ? prev : { ...prev, [id]: label }));
                            }}
                            className="absolute inset-0 w-full h-full object-cover opacity-0 transition-opacity"
                          />
                        ) : null}
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          className="w-full h-full object-cover transition-all"
                        />
                        {item.durationLabel ? (
                          <span className="absolute top-2 right-2 text-xs font-semibold bg-black/80 text-white px-2 py-0.5 rounded">
                            {item.durationLabel}
                          </span>
                        ) : null}
                      </div>
                    </Link>
                    <div className="mt-3 flex gap-3">
                      <Link href={`/the-floor/channel/${item.channelId || item.channel?.id || ''}`} className="flex-shrink-0">
                        <Avatar src={item.creatorAvatar} name={item.creatorName} size="sm" />
                      </Link>
                      <div className="min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <Link href={`/the-floor/watch/${item._id || item.id}`} className="min-w-0">
                            <p className="font-semibold text-emerald-50 leading-snug line-clamp-2">
                              {item.title}
                            </p>
                          </Link>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                const id = String(item._id || item.id || '');
                                setOpenMenuId((prev) => (prev === id ? null : id));
                              }}
                              className="p-1 rounded-md hover:bg-emerald-900/40"
                              aria-label="Video options"
                            >
                              <MoreVertical className="w-4 h-4 text-emerald-100/80" />
                            </button>
                              {openMenuId === String(item._id || item.id || '') ? (
                                <div className="absolute right-0 mt-2 w-44 rounded-xl border border-emerald-900/70 bg-[#0f1a17] shadow-lg">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      handleToggleFavorite(item as Video);
                                    }}
                                    className="w-full text-left px-4 py-2 text-xs text-emerald-100 hover:bg-emerald-900/40 rounded-xl"
                                  >
                                    {item.hasFavorited ? 'Remove from favorites' : 'Add to favorites'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setOpenMenuId(null);
                                      openShareForVideo(item as Video);
                                    }}
                                    className="w-full text-left px-4 py-2 text-xs text-emerald-100 hover:bg-emerald-900/40 rounded-xl flex items-center gap-2"
                                  >
                                    <Share2 className="w-4 h-4" />
                                    Share
                                  </button>
                                </div>
                              ) : null}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-emerald-200/70">
                          <Link
                            href={`/the-floor/channel/${item.channelId || item.channel?.id || ''}`}
                            className="text-sm text-emerald-200/70 hover:text-emerald-100"
                          >
                            {item.channelName}
                          </Link>
                          <span className="text-xs text-emerald-200/60">
                            {item.viewCount ?? 0} views •{' '}
                            {formatDistanceToNow(new Date(item.createdAt || Date.now()), {
                              addSuffix: true,
                            })}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-emerald-200/60">
                          <span className="text-xs text-emerald-200/50">
                            {item.commentCount ?? 0} comments
                          </span>
                          <span className="text-xs text-emerald-200/60">
                            Yay {item.yayCount ?? 0} • Nay {item.nayCount ?? 0}
                          </span>
                        </div>

                      </div>
                    </div>
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        </main>
      </div>
      <ShareDialog
        open={shareOpen && !!shareTarget}
        onClose={() => setShareOpen(false)}
        itemTitle={shareTarget?.title ?? 'Video'}
        itemUrl={shareTarget?.url ?? ''}
        enableExternal
        enableMemo
        enablePrimer
      />
    </div>
  );
}
