'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Menu, X, Mic, Plus, Bell, ChevronDown, ChevronUp } from 'lucide-react';
import { playlists, videos, channels as channelApi, type Video, type Channel as ApiChannel } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { Avatar, Button, Input } from '@/components/ui';
import { Checkbox } from '@/components/ui/checkbox';

type NavItem = { label: string; href: string; id: string; icon: { active: string; inactive: string } };
const floorNav: NavItem[] = [
  { id: 'history', label: 'History', href: '/the-floor/history', icon: { active: '/nav/history_a_drk.png', inactive: '/nav/history_iw.png' } },
  { id: 'playlists', label: 'Playlists', href: '/the-floor/playlists', icon: { active: '/nav/playlist_a_drk.png', inactive: '/nav/playlist_iw.png' } },
  { id: 'favorites', label: 'Favorites', href: '/the-floor/favorites', icon: { active: '/nav/favorites_a_drk.png', inactive: '/nav/favorites_iw.png' } },
  { id: 'your_videos', label: 'Your videos', href: '/the-floor/your-videos', icon: { active: '/nav/video_a_drk.png', inactive: '/nav/video_iw.png' } },
  { id: 'settings', label: 'Settings', href: '/the-floor/settings', icon: { active: '/nav/settings_a_drk.png', inactive: '/nav/settings_iw.png' } },
  { id: 'help', label: 'Help', href: '/the-floor/help', icon: { active: '/nav/help_a_drk.png', inactive: '/nav/help_w.png' } },
  { id: 'feedback', label: 'Send feedback', href: '/the-floor/feedback', icon: { active: '/nav/feedback_a_drk.png', inactive: '/nav/feedback_w.png' } },
];

export default function CreatePlaylistView() {
  const { user, isAuthenticated } = useAuthStore();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<{ id: string; title: string } | null>(null);
  const [videoItems, setVideoItems] = useState<Video[]>([]);
  const [selectedVideoIds, setSelectedVideoIds] = useState<Set<string>>(new Set());
  const [isVideoLoading, setIsVideoLoading] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [headerAvatar, setHeaderAvatar] = useState<string | null>(null);
  const [navExpanded, setNavExpanded] = useState(false);
  const [subsExpanded, setSubsExpanded] = useState(false);
  const [subscriptions, setSubscriptions] = useState<ApiChannel[]>([]);
  const [isSubsLoading, setIsSubsLoading] = useState(false);
  const [isNavCollapsed, setIsNavCollapsed] = useState(true);

  const visibleNav = navExpanded ? floorNav : floorNav.slice(0, 5);
  const visibleSubs = subsExpanded ? subscriptions : subscriptions.slice(0, 5);

  useEffect(() => {
    const loadVideos = async () => {
      if (!isAuthenticated) {
        setVideoItems([]);
        return;
      }
      try {
        setIsVideoLoading(true);
        const res = await videos.list({ page: 1, limit: 60 });
        setVideoItems(res.data ?? []);
      } catch {
        setVideoItems([]);
      } finally {
        setIsVideoLoading(false);
      }
    };

    loadVideos();
  }, [isAuthenticated]);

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

  const toggleSelect = (id: string) => {
    setSelectedVideoIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedIds = useMemo(() => Array.from(selectedVideoIds), [selectedVideoIds]);

  const handleCreate = async () => {
    if (!title.trim()) return;
    setError('');
    setSuccess(null);
    try {
      const created = await playlists.create({
        title: title.trim(),
        description: description.trim() || undefined,
        isPublic,
      });
      const playlistId = created.data.id;
      for (const videoId of selectedIds) {
        await playlists.addItem(playlistId, videoId);
      }
      setTitle('');
      setDescription('');
      setIsPublic(false);
      setSelectedVideoIds(new Set());
      setSuccess({ id: playlistId, title: created.data.title });
    } catch (err: any) {
      setError(err?.message || 'Failed to create playlist');
    }
  };

  return (
    <div className="fixed inset-0 flex flex-col bg-[#0c1412] text-emerald-50">
      <header className="border-b border-emerald-900/60 bg-[#111c19]/90 backdrop-blur">
        <div className="grid h-14 grid-cols-5 items-center px-4 lg:hidden">
          <button
            className="justify-self-center p-2 rounded-lg hover:bg-emerald-900/40"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'}
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <Link href="/feed" aria-label="Back to home feed" className="justify-self-center h-10 w-10 flex items-center justify-center">
            <img src="/share/iswi-linc_icon_drk.png" className="h-10 w-10 object-contain" alt="Iswi-Linc" />
          </Link>
          <Link href="/the-floor" aria-label="The Floor" className="justify-self-center h-12 w-12 flex items-center justify-center">
            <img src="/nav/video_a_drk.png" className="h-12 w-12 object-contain" alt="" />
          </Link>
          <button className="justify-self-center p-2 rounded-full hover:bg-emerald-900/50" aria-label="Notifications">
            <Bell className="w-5 h-5" />
          </button>
          {headerAvatar ? (
            <Avatar src={headerAvatar} name={user?.displayName || 'User'} size="sm" className="h-12 w-12 justify-self-center" />
          ) : (
            <div className="h-12 w-12 justify-self-center rounded-full bg-emerald-900/50 border border-emerald-800/60" />
          )}
        </div>
        <div className="hidden h-14 items-center justify-between px-4 gap-4 lg:flex">
          <button
            className="inline-flex p-2 rounded-lg hover:bg-emerald-900/40"
            onClick={() => setIsNavCollapsed((v) => !v)}
            aria-label={isNavCollapsed ? 'Expand navigation' : 'Collapse navigation'}
          >
            {isNavCollapsed ? <Menu className="w-5 h-5" /> : <X className="w-5 h-5" />}
          </button>
          <div className="flex items-center">
            <Link href="/feed" aria-label="Back to home feed" className="mx-[15px] h-10 w-10 flex items-center justify-center shrink-0">
              <img src="/share/iswi-linc_icon_drk.png" className="h-10 w-10 object-contain" alt="Iswi-Linc" />
            </Link>
            <Link href="/the-floor" aria-label="The Floor" className="h-12 w-12 flex items-center justify-center shrink-0">
              <img src="/nav/video_a_drk.png" className="h-12 w-12 object-contain" alt="" />
            </Link>
            <Link href="/the-floor" className="text-sm sm:text-base font-display font-bold text-[#3C6F4D]">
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

          <div className="flex items-center justify-end gap-3">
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
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        <aside
          className={`${
            mobileNavOpen ? 'block' : 'hidden'
          } lg:flex ${isNavCollapsed ? 'w-[50px]' : 'w-72'} flex-shrink-0 border-r border-emerald-900/60 bg-[#0f1a17] h-full overflow-y-auto`}
        >
          {isNavCollapsed ? (
            <div className="flex flex-col items-center gap-3 py-4 w-full">
              <Link
                href="/the-floor"
                className="p-2 rounded-lg hover:bg-emerald-900/40"
                aria-label="Home"
              >
                <img src="/nav/home_a_drk.png" alt="" className="w-5 h-5" />
              </Link>
              {floorNav.map((item) => {
                const isActive = item.id === 'playlists';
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
                  <img src="/nav/logout_a_drk.png" alt="" className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-6 w-full">
              <Link
                href="/the-floor"
                className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-emerald-900/40"
              >
                <Checkbox
                  checked={false}
                  className="relative -top-0.5 w-7 h-7 border-0 custom-checkbox floor-checkbox checkbox-no-bg"
                />
                <img src="/nav/home_a_drk.png" alt="" className="w-5 h-5" />
                <span>Home</span>
              </Link>

              <div className="space-y-2">
                <p className="text-xs uppercase text-emerald-200/70 px-3">The Floor</p>
                {visibleNav.map((item) => {
                  const isActive = item.id === 'playlists';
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
                  <img src="/nav/logout_a_drk.png" alt="" className="w-4 h-4" />
                  Exit
                </Link>
              </div>
            </div>
          )}
        </aside>

        <main className="flex-1 min-w-0 overflow-y-auto">
          <div className="px-6 py-5 max-w-5xl mx-auto space-y-6">
            <div className="p-6 rounded-xl bg-[#0f1a17] border border-emerald-900/70">
              <h1 className="text-2xl font-display font-bold">Create a playlist</h1>
              <p className="text-emerald-200/70 text-sm mt-1">
                Build a queue of videos to watch in order.
              </p>

              {error ? <p className="text-sm text-red-300 mt-3">{error}</p> : null}
              {success ? (
                <div className="mt-3 text-sm text-emerald-200/80">
                  Playlist created: <span className="font-semibold">{success.title}</span>.{' '}
                  <Link href={`/the-floor/playlists/${success.id}`} className="underline text-emerald-100">
                    View playlist
                  </Link>{' '}
                  <span className="text-emerald-200/60">or </span>
                  <Link href="/the-floor/playlists" className="underline text-emerald-100">
                    back to playlists
                  </Link>
                </div>
              ) : null}

              <div className="mt-4 grid gap-3">
                <Input
                  label="Playlist title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="My Playlist"
                />
                <Input
                  label="Description (optional)"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What's this playlist about?"
                />
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsPublic((v) => !v)}
                    className={`px-4 py-2 rounded-lg border text-sm ${
                      isPublic
                        ? 'bg-emerald-500/20 text-emerald-100 border-emerald-500/40'
                        : 'border-emerald-900/60 text-emerald-200/70'
                    }`}
                  >
                    {isPublic ? 'Public' : 'Private'}
                  </button>
                  <Button size="sm" onClick={handleCreate}>
                    Create playlist
                  </Button>
                </div>
              </div>
            </div>

            <div className="p-6 rounded-xl bg-[#0f1a17] border border-emerald-900/70">
              <h2 className="text-lg font-semibold mb-3">Add videos</h2>
              {isVideoLoading ? (
                <div className="text-sm text-emerald-200/70">Loading videos...</div>
              ) : videoItems.length === 0 ? (
                <div className="text-sm text-emerald-200/70">No videos available.</div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {videoItems.map((video) => {
                    const vid = video.id;
                    const selected = selectedVideoIds.has(vid);
                    const thumb =
                      video.thumbnailUrl ||
                      (video.mediaType?.startsWith('image/') ? video.mediaUrl : '/thumbnails/thumb_1.png');
                    return (
                      <button
                        key={vid}
                        type="button"
                        onClick={() => toggleSelect(vid)}
                        className={`text-left rounded-xl border transition-all ${
                          selected
                            ? 'border-emerald-500/70 bg-emerald-900/40'
                            : 'border-emerald-900/60 bg-[#0c1412]'
                        }`}
                      >
                        <div className="relative aspect-video rounded-xl overflow-hidden">
                          <img src={thumb} alt={video.title} className="w-full h-full object-cover" />
                          {selected ? (
                            <span className="absolute top-2 left-2 text-xs font-semibold bg-emerald-500 text-emerald-950 px-2 py-0.5 rounded">
                              Selected
                            </span>
                          ) : null}
                        </div>
                        <div className="p-3">
                          <p className="font-semibold text-emerald-50 line-clamp-2">{video.title}</p>
                          <p className="text-xs text-emerald-200/60 mt-1">
                            {video.viewCount ?? 0} views
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
