'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { playlists, videos, type Video } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { Button, Input } from '@/components/ui';

export default function CreatePlaylistView() {
  const { isAuthenticated } = useAuthStore();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<{ id: string; title: string } | null>(null);
  const [videoItems, setVideoItems] = useState<Video[]>([]);
  const [selectedVideoIds, setSelectedVideoIds] = useState<Set<string>>(new Set());
  const [isVideoLoading, setIsVideoLoading] = useState(false);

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
    <div className="min-h-screen bg-[#0c1412] text-emerald-50 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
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
                  (video.mediaType?.startsWith('image/') ? video.mediaUrl : '/thumbnails/prop_thumb_1.png');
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
    </div>
  );
}
