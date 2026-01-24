'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Bell,
  UserPlus,
  ThumbsUp,
  ThumbsDown,
  Menu,
  Mic,
  Plus,
  Search,
} from 'lucide-react';

import { Avatar, Button, Card } from '@/components/ui';
import { videos, channels, type Video } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

export default function WatchVideoPage() {
  const params = useParams();
  const videoId = String((params as any)?.id || '');
  const { isAuthenticated, user } = useAuthStore();
  const [headerAvatar, setHeaderAvatar] = useState<string | null>(null);

  const [video, setVideo] = useState<Video | null>(null);
  const [related, setRelated] = useState<Video[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [isReacting, setIsReacting] = useState(false);

  useEffect(() => {
    if (!videoId) return;
    const load = async () => {
      try {
        setIsLoading(true);
        const res = await videos.getById(videoId);
        setVideo(res.data);

        await videos.view(videoId);
        setVideo((prev) =>
          prev ? { ...prev, viewCount: (prev.viewCount ?? 0) + 1 } : prev
        );

        const category = res.data?.category ?? undefined;
        const relatedRes = await videos.list({ category, page: 1, limit: 12 });
        setRelated((relatedRes.data ?? []).filter((v) => v.id !== videoId));
      } catch (error) {
        console.error('Failed to load video:', error);
        setVideo(null);
        setRelated([]);
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [videoId]);

  useEffect(() => {
    setHeaderAvatar(user?.avatar || null);
  }, [user?.avatar]);

  const handleSubscribe = async () => {
    if (!video?.channel?.id) return;
    if (!isAuthenticated) return;
    try {
      setIsSubscribing(true);
      if (video.channel?.isSubscribed) {
        await channels.unsubscribe(video.channel.id);
        setVideo({
          ...video,
          channel: { ...video.channel, isSubscribed: false },
        });
      } else {
        await channels.subscribe(video.channel.id);
        setVideo({
          ...video,
          channel: { ...video.channel, isSubscribed: true },
        });
      }
    } catch (error) {
      console.error('Failed to update subscription:', error);
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleYay = async () => {
    if (!video || !isAuthenticated || isReacting) return;
    try {
      setIsReacting(true);
      if (video.hasYayed) {
        const res = await videos.removeYay(video.id);
        setVideo({ ...video, hasYayed: false, yayCount: res.data.yayCount, nayCount: res.data.nayCount });
        return;
      }
      const res = await videos.yay(video.id);
      setVideo({ ...video, hasYayed: true, hasNayed: false, yayCount: res.data.yayCount, nayCount: res.data.nayCount });
    } catch (error) {
      console.error('Failed to yay video:', error);
    } finally {
      setIsReacting(false);
    }
  };

  const handleNay = async () => {
    if (!video || !isAuthenticated || isReacting) return;
    try {
      setIsReacting(true);
      if (video.hasNayed) {
        const res = await videos.removeNay(video.id);
        setVideo({ ...video, hasNayed: false, yayCount: res.data.yayCount, nayCount: res.data.nayCount });
        return;
      }
      const res = await videos.nay(video.id);
      setVideo({ ...video, hasNayed: true, hasYayed: false, yayCount: res.data.yayCount, nayCount: res.data.nayCount });
    } catch (error) {
      console.error('Failed to nay video:', error);
    } finally {
      setIsReacting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="fixed inset-0 bg-[#0c1412] text-emerald-50 p-6 overflow-y-auto">
        <Card className="p-6 bg-[#0f1a17] border-emerald-900/70">Loading...</Card>
      </div>
    );
  }

  if (!video) {
    return (
      <div className="fixed inset-0 bg-[#0c1412] text-emerald-50 p-6 overflow-y-auto">
        <Card className="p-6 bg-[#0f1a17] border-emerald-900/70">Video not found.</Card>
      </div>
    );
  }

  const channel = video.channel;

  return (
    <div className="fixed inset-0 bg-[#0c1412] text-emerald-50 flex flex-col">
      <header className="h-14 border-b border-emerald-900/60 bg-[#111c19]/90 backdrop-blur flex items-center px-4 gap-4">
        <button className="p-2 rounded-lg hover:bg-emerald-900/40 lg:hidden" aria-label="Toggle navigation">
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <Menu className="w-5 h-5 hidden lg:block text-emerald-200/60" />
          <img src="/icons/tv_logo.png" className="h-8" alt="The Vote" />
          <span className="text-lg font-display font-bold text-emerald-50">The Floor</span>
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

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-6xl mx-auto grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-4">
          <div className="rounded-xl overflow-hidden bg-emerald-950/60">
            <video
              src={video.mediaUrl}
              controls
              className="w-full aspect-video bg-black"
            />
          </div>

          <div>
            <h1 className="text-xl font-display font-bold">{video.title}</h1>
            <p className="text-emerald-200/70 text-sm">
              {video.viewCount ?? 0} views • {new Date(video.createdAt || Date.now()).toLocaleDateString()}
            </p>
          </div>

          <div className="p-4 bg-[#0f1a17] border border-emerald-900/70 rounded-xl flex items-center gap-4">
            <Avatar src={channel?.avatar} name={channel?.name} size="md" />
            <div className="flex-1">
              <p className="font-semibold">{channel?.name}</p>
              <p className="text-xs text-emerald-200/70">
                {channel?.subscribersCount ?? 0} subscribers
              </p>
            </div>
            <Button
              onClick={handleSubscribe}
              disabled={isSubscribing}
              className={`gap-2 ${
                channel?.isSubscribed
                  ? 'bg-emerald-900/40 text-emerald-100 hover:bg-emerald-900/60'
                  : 'bg-emerald-500 text-emerald-950 hover:bg-emerald-400'
              }`}
            >
              {channel?.isSubscribed ? <Bell className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {channel?.isSubscribed ? 'Subscribed' : 'Subscribe'}
            </Button>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleYay}
              className={`px-3 py-2 rounded-lg border border-emerald-900/60 text-sm flex items-center gap-1 ${
                video.hasYayed ? 'bg-emerald-500/20 text-emerald-100' : 'text-emerald-200/70 hover:text-emerald-50'
              }`}
            >
              <ThumbsUp className="w-4 h-4" /> {video.yayCount ?? 0}
            </button>
            <button
              onClick={handleNay}
              className={`px-3 py-2 rounded-lg border border-emerald-900/60 text-sm flex items-center gap-1 ${
                video.hasNayed ? 'bg-emerald-500/20 text-emerald-100' : 'text-emerald-200/70 hover:text-emerald-50'
              }`}
            >
              <ThumbsDown className="w-4 h-4" /> {video.nayCount ?? 0}
            </button>
          </div>

          {video.description ? (
            <div className="p-4 bg-[#0f1a17] border border-emerald-900/70 rounded-xl">
              <p className="text-emerald-200/80 whitespace-pre-line">{video.description}</p>
            </div>
          ) : null}

          <div className="space-y-3">
            <h2 className="text-sm uppercase text-emerald-200/70">
              Comments ({video.commentCount ?? 0})
            </h2>
            <div className="p-4 bg-[#0f1a17] border border-emerald-900/70 rounded-xl space-y-3">
              <textarea
                className="w-full rounded-lg bg-[#0c1412] border border-emerald-900/70 px-3 py-2 text-emerald-50 min-h-[100px]"
                placeholder="Add a comment..."
              />
              <div className="flex justify-end">
                <Button className="bg-emerald-500 text-emerald-950 hover:bg-emerald-400">
                  Comment
                </Button>
              </div>
              <p className="text-sm text-emerald-200/60">No comments yet.</p>
            </div>
          </div>
        </div>

        <aside className="space-y-4">
          <h2 className="text-sm uppercase text-emerald-200/70">Up next</h2>
          <div className="space-y-4">
            {related.map((item) => (
              <Link key={item.id} href={`/the-floor/watch/${item.id}`} className="flex gap-3">
                <div className="w-40 aspect-video rounded-lg overflow-hidden bg-emerald-950/60 flex-shrink-0">
                  <img
                    src={item.thumbnailUrl || '/thumbnails/prop_thumb_2.png'}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold line-clamp-2">{item.title}</p>
                  <p className="text-xs text-emerald-200/70">
                    {item.channel?.name ?? 'Channel'}
                  </p>
                  <p className="text-xs text-emerald-200/60">
                    {item.viewCount ?? 0} views
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </aside>
        </div>
      </div>
    </div>
  );
}
