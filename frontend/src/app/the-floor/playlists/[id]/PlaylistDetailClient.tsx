'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { playlists, videos, type Playlist, type PlaylistItem, type Video } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { Button, Avatar } from '@/components/ui';
import { ArrowUp, ArrowDown, Trash2, Plus, Bell, Menu, Mic, Search, X } from 'lucide-react';

export default function PlaylistDetailClient() {
  const params = useParams();
  const playlistId = String((params as any)?.id || '');
  const { user, isAuthenticated } = useAuthStore();
  const [headerAvatar, setHeaderAvatar] = useState<string | null>(null);

  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [items, setItems] = useState<PlaylistItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(false);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Video[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState('');

  const isOwner = !!playlist && playlist.ownerId === user?.id;

  useEffect(() => {
    const load = async () => {
      if (!playlistId) return;
      try {
        setIsLoading(true);
        const res = await playlists.getById(playlistId);
        setPlaylist(res.data);
        const list = Array.isArray(res.data.items) ? res.data.items : [];
        setItems(list);
        setCurrentIndex(0);
        setEditTitle(res.data.title || '');
        setEditDescription(res.data.description || '');
        setEditIsPublic(!!res.data.isPublic);
      } catch (err) {
        setPlaylist(null);
        setItems([]);
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [playlistId]);

  useEffect(() => {
    setHeaderAvatar(user?.avatar || null);
  }, [user?.avatar]);

  useEffect(() => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    const handle = setTimeout(async () => {
      try {
        setIsSearching(true);
        const res = await videos.list({ q: query.trim(), page: 1, limit: 20 });
        setSearchResults(res.data ?? []);
      } catch {
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 250);
    return () => clearTimeout(handle);
  }, [query]);

  const currentItem = items[currentIndex];
  const currentVideo = currentItem?.video ?? null;

  const handleEnded = () => {
    if (currentIndex < items.length - 1) {
      setCurrentIndex((i) => i + 1);
    }
  };

  const handleReorder = async (from: number, to: number) => {
    if (!isOwner) return;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setItems(next);
    try {
      await playlists.reorderItems(
        playlistId,
        next.map((i) => i.id)
      );
    } catch (err) {
      setError('Failed to reorder playlist');
    }
  };

  const handleRemove = async (itemId: string) => {
    if (!isOwner) return;
    try {
      await playlists.removeItem(itemId);
      const next = items.filter((i) => i.id !== itemId);
      setItems(next);
      setCurrentIndex((idx) => Math.min(idx, Math.max(0, next.length - 1)));
    } catch {
      setError('Failed to remove item');
    }
  };

  const handleAdd = async (videoId: string) => {
    if (!isOwner || !isAuthenticated) return;
    try {
      const res = await playlists.addItem(playlistId, videoId);
      setItems((prev) => [...prev, res.data]);
      setQuery('');
      setSearchResults([]);
    } catch {
      setError('Failed to add video');
    }
  };

  const handleSave = async () => {
    if (!isOwner) return;
    const nextTitle = editTitle.trim();
    if (!nextTitle) {
      setError('Title is required');
      return;
    }
    try {
      setIsSaving(true);
      setError('');
      const res = await playlists.update(playlistId, {
        title: nextTitle,
        description: editDescription.trim() || undefined,
        isPublic: editIsPublic,
      });
      setPlaylist(res.data);
      setEditTitle(res.data.title || '');
      setEditDescription(res.data.description || '');
      setEditIsPublic(!!res.data.isPublic);
    } catch {
      setError('Failed to update playlist');
    } finally {
      setIsSaving(false);
    }
  };

  const durationLabel = useMemo(() => {
    const count = items.length;
    return count === 1 ? '1 video' : `${count} videos`;
  }, [items.length]);

  if (isLoading) {
    return (
      <div className="fixed inset-0 bg-[#0c1412] text-emerald-50 p-6 overflow-y-auto">
        <div
          className="p-6 rounded-xl"
          style={{ backgroundColor: '#0f1a17', border: '1px solid rgba(16,185,129,0.25)' }}
        >
          Loading...
        </div>
      </div>
    );
  }

  if (!playlist) {
    return (
      <div className="fixed inset-0 bg-[#0c1412] text-emerald-50 p-6 overflow-y-auto">
        <div
          className="p-6 rounded-xl"
          style={{ backgroundColor: '#0f1a17', border: '1px solid rgba(16,185,129,0.25)' }}
        >
          Playlist not found.
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-[#0c1412] text-emerald-50 flex flex-col">
      <header className="border-b border-emerald-900/60 bg-[#111c19]/90 backdrop-blur">
        <div className="grid h-14 grid-cols-5 items-center px-4 lg:hidden">
          <button className="justify-self-center p-2 rounded-lg hover:bg-emerald-900/40" aria-label="Toggle navigation">
            <Menu className="w-5 h-5" />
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
          <X className="w-5 h-5 text-emerald-200/60" />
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
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-200/70" />
              <input
                placeholder="Search videos"
                className="w-full pl-9 pr-3 py-2 rounded-full bg-[#0f1a17] border border-emerald-900/70 text-sm text-emerald-50 placeholder:text-emerald-200/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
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
            <Avatar src={headerAvatar} name={user?.displayName || 'User'} size="sm" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-emerald-900/50 border border-emerald-800/60" />
          )}
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-6xl mx-auto grid gap-6 lg:grid-cols-[2fr_1fr]">
          <div className="space-y-4">
            <div className="rounded-xl overflow-hidden bg-emerald-950/60">
              {currentVideo ? (
                <video
                  src={currentVideo.mediaUrl}
                  controls
                  autoPlay
                  playsInline
                  onEnded={handleEnded}
                  className="w-full aspect-video bg-black"
                />
              ) : (
                <div className="w-full aspect-video bg-emerald-950/60 flex items-center justify-center text-emerald-200/70">
                  No videos in this playlist
                </div>
              )}
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold">{playlist.title}</h1>
              <p className="text-emerald-200/70 text-sm">{durationLabel}</p>
              {playlist.description ? (
                <p className="text-emerald-200/70 mt-2">{playlist.description}</p>
              ) : null}
              <p className="text-xs text-emerald-200/60 mt-2">
                {playlist.isPublic ? 'Public playlist' : 'Private playlist'}
              </p>
            </div>
          </div>

          <aside className="space-y-4">
            {error ? <p className="text-sm text-red-300">{error}</p> : null}

            {isOwner ? (
              <div className="p-4 rounded-xl bg-[#0f1a17] border border-emerald-900/70 space-y-3">
                <p className="text-sm font-semibold">Edit playlist</p>
                <div className="space-y-2">
                  <input
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="Playlist title"
                    className="w-full rounded-lg bg-[#0c1412] border border-emerald-900/70 px-3 py-2 text-emerald-50 text-sm"
                  />
                  <textarea
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="Description"
                    className="w-full rounded-lg bg-[#0c1412] border border-emerald-900/70 px-3 py-2 text-emerald-50 text-sm min-h-[88px]"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditIsPublic((v) => !v)}
                      className={`px-3 py-2 rounded-lg border text-xs ${
                        editIsPublic
                          ? 'bg-emerald-500/20 text-emerald-100 border-emerald-500/40'
                          : 'border-emerald-900/60 text-emerald-200/70'
                      }`}
                    >
                      {editIsPublic ? 'Public' : 'Private'}
                    </button>
                    <Button size="sm" onClick={handleSave} disabled={isSaving}>
                      {isSaving ? 'Saving...' : 'Save'}
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}

            {isOwner ? (
              <div className="p-4 rounded-xl bg-[#0f1a17] border border-emerald-900/70 space-y-3">
                <p className="text-sm font-semibold">Add videos</p>
                <div className="flex gap-2">
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search videos"
                    className="flex-1 rounded-lg bg-[#0c1412] border border-emerald-900/70 px-3 py-2 text-emerald-50 text-sm"
                  />
                </div>
                {isSearching ? (
                  <p className="text-xs text-emerald-200/60">Searching...</p>
                ) : searchResults.length > 0 ? (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {searchResults.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleAdd(v.id)}
                        className="w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm bg-[#0c1412] border border-emerald-900/60 hover:bg-emerald-900/40"
                      >
                        <span className="truncate">{v.title}</span>
                        <Plus className="w-4 h-4" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="p-4 rounded-xl bg-[#0f1a17] border border-emerald-900/70 space-y-3">
              <p className="text-sm font-semibold">Playlist</p>
              {items.length === 0 ? (
                <p className="text-sm text-emerald-200/60">No videos yet.</p>
              ) : (
                <div className="space-y-2">
                  {items.map((item, index) => {
                    const vid = item.video;
                    const thumb =
                      vid?.thumbnailUrl ||
                      (vid?.mediaType?.startsWith('image/') ? vid?.mediaUrl : '/thumbnails/thumb_2.png');
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-3 p-2 rounded-lg border ${
                          index === currentIndex
                            ? 'border-emerald-500/60 bg-emerald-900/40'
                            : 'border-emerald-900/60 bg-[#0c1412]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setCurrentIndex(index)}
                          className="flex-1 min-w-0 flex items-center gap-3 text-left"
                        >
                          <div className="w-16 aspect-video rounded-md overflow-hidden bg-emerald-950/60 flex-shrink-0">
                            <img src={thumb} alt={vid?.title || 'Video'} className="w-full h-full object-cover" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{vid?.title || 'Video'}</p>
                            <p className="text-xs text-emerald-200/60">
                              {vid?.channel?.name ?? 'Channel'}
                            </p>
                          </div>
                        </button>
                        {isOwner ? (
                          <div className="flex items-center gap-1">
                            <button onClick={() => handleReorder(index, index - 1)} className="p-1">
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleReorder(index, index + 1)} className="p-1">
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleRemove(item.id)} className="p-1 text-red-300">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
