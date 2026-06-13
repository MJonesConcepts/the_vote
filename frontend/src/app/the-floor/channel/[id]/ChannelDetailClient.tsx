'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Bell, UserPlus, ThumbsUp, ThumbsDown } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

import { Avatar, Button } from '@/components/ui';
import { channels, type Channel, type Video } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

export default function ChannelDetailClient() {
  const params = useParams();
  const channelId = String((params as any)?.id || '');
  const [wasCreated, setWasCreated] = useState(false);
  const { isAuthenticated } = useAuthStore();

  const [channel, setChannel] = useState<Channel | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [isReacting, setIsReacting] = useState(false);
  const [durationOverrides, setDurationOverrides] = useState<Record<string, string>>({});

  const formatDuration = (seconds?: number | null) => {
    if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null;
    const s = Math.floor(seconds);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${m}:${String(r).padStart(2, '0')}`;
  };

  const startMutedPreview = (video: HTMLVideoElement) => {
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.play().catch(() => undefined);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    setWasCreated(params.get('created') === '1');
  }, []);

  useEffect(() => {
    if (!channelId) return;
    const load = async () => {
      try {
        setIsLoading(true);
        const [channelRes, videosRes] = await Promise.all([
          channels.getById(channelId),
          channels.getVideos(channelId, 1, 40),
        ]);
        setChannel(channelRes.data);
        setVideos(videosRes.data ?? []);
      } catch (error) {
        console.error('Failed to load channel:', error);
        setChannel(null);
        setVideos([]);
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [channelId]);

  const handleSubscribe = async () => {
    if (!channel) return;
    if (!isAuthenticated) {
      return;
    }
    try {
      setIsSubscribing(true);
      if (channel.isSubscribed) {
        await channels.unsubscribe(channel.id);
        setChannel({ ...channel, isSubscribed: false });
      } else {
        await channels.subscribe(channel.id);
        setChannel({ ...channel, isSubscribed: true });
      }
    } catch (error) {
      console.error('Failed to update subscription:', error);
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleYay = async () => {
    if (!channel || !isAuthenticated || isReacting) return;
    try {
      setIsReacting(true);
      if (channel.hasYayed) {
        const res = await channels.removeYay(channel.id);
        setChannel({
          ...channel,
          hasYayed: false,
          yayCount: res.data.yayCount,
          nayCount: res.data.nayCount,
        });
        return;
      }
      const res = await channels.yay(channel.id);
      setChannel({
        ...channel,
        hasYayed: true,
        hasNayed: false,
        yayCount: res.data.yayCount,
        nayCount: res.data.nayCount,
      });
    } catch (error) {
      console.error('Failed to yay channel:', error);
    } finally {
      setIsReacting(false);
    }
  };

  const handleNay = async () => {
    if (!channel || !isAuthenticated || isReacting) return;
    try {
      setIsReacting(true);
      if (channel.hasNayed) {
        const res = await channels.removeNay(channel.id);
        setChannel({
          ...channel,
          hasNayed: false,
          yayCount: res.data.yayCount,
          nayCount: res.data.nayCount,
        });
        return;
      }
      const res = await channels.nay(channel.id);
      setChannel({
        ...channel,
        hasNayed: true,
        hasYayed: false,
        yayCount: res.data.yayCount,
        nayCount: res.data.nayCount,
      });
    } catch (error) {
      console.error('Failed to nay channel:', error);
    } finally {
      setIsReacting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0c1412] text-emerald-50 p-6">
        <div
          className="p-6 rounded-xl"
          style={{ backgroundColor: '#0f1a17', border: '1px solid rgba(16,185,129,0.25)' }}
        >
          Loading...
        </div>
      </div>
    );
  }

  if (!channel) {
    return (
      <div className="min-h-screen bg-[#0c1412] text-emerald-50 p-6">
        <div
          className="p-6 rounded-xl"
          style={{ backgroundColor: '#0f1a17', border: '1px solid rgba(16,185,129,0.25)' }}
        >
          Channel not found.
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0c1412] text-emerald-50 p-6">
      <div className="fixed inset-0 bg-[#0c1412] -z-10" aria-hidden="true" />
      <div className="max-w-5xl mx-auto space-y-6">
        <div
          className="p-6 rounded-xl"
          style={{ backgroundColor: '#0f1a17', border: '1px solid rgba(16,185,129,0.25)' }}
        >
          <div className="flex items-center gap-4">
            <Avatar src={channel.avatar} name={channel.name} size="lg" />
            <div className="flex-1">
              <h1 className="text-2xl font-display font-bold">{channel.name}</h1>
              <p className="text-emerald-200/70 text-sm">
                {channel.subscribersCount ?? 0} subscribers • {channel.videosCount ?? 0} videos
              </p>
              {channel.description ? (
                <p className="text-emerald-200/70 mt-2">{channel.description}</p>
              ) : null}
            </div>
            <div className="flex items-center gap-3">
              <Button
                onClick={handleSubscribe}
                disabled={isSubscribing}
                className={`gap-2 ${
                  channel.isSubscribed
                    ? 'bg-emerald-900/40 text-emerald-100 hover:bg-emerald-900/60'
                    : 'bg-emerald-500 text-emerald-950 hover:bg-emerald-400'
                }`}
              >
                {channel.isSubscribed ? <Bell className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                {channel.isSubscribed ? 'Subscribed' : 'Subscribe'}
              </Button>
              <button
                onClick={handleYay}
                className={`px-3 py-2 rounded-lg border border-emerald-900/60 text-sm flex items-center gap-1 ${
                  channel.hasYayed ? 'bg-emerald-500/20 text-emerald-100' : 'text-emerald-200/70 hover:text-emerald-50'
                }`}
              >
                <ThumbsUp className="w-4 h-4" /> {channel.yayCount ?? 0}
              </button>
              <button
                onClick={handleNay}
                className={`px-3 py-2 rounded-lg border border-emerald-900/60 text-sm flex items-center gap-1 ${
                  channel.hasNayed ? 'bg-emerald-500/20 text-emerald-100' : 'text-emerald-200/70 hover:text-emerald-50'
                }`}
              >
                <ThumbsDown className="w-4 h-4" /> {channel.nayCount ?? 0}
              </button>
            </div>
          </div>
        </div>
        {wasCreated ? (
          <div
            className="rounded-xl border border-emerald-900/70 p-4 text-sm text-emerald-100"
            style={{ backgroundColor: '#0f1a17' }}
          >
            Channel successfully created.{' '}
            <Link href="/the-floor/upload" className="text-emerald-300 hover:text-emerald-200 underline">
              Click here to go back to video creator
            </Link>
            .
          </div>
        ) : null}

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((video) => {
            const vid = (video as any)?.id ?? (video as any)?._id ?? '';
            const durationLabel = formatDuration(video.durationSeconds) ?? durationOverrides[String(vid)] ?? null;
            const channelName = video.channel?.name ?? channel?.name ?? 'Channel';
            return (
              <Link key={vid} href={`/the-floor/watch/${vid}`} className="group">
                <div className="relative aspect-video rounded-xl overflow-hidden bg-emerald-950/60">
                  <img
                    src={video.thumbnailUrl || '/thumbnails/thumb_1.png'}
                    alt={video.title}
                    className={`h-full w-full object-cover transition-transform group-hover:scale-[1.02] ${video.mediaType?.startsWith('video/') ? 'hidden md:block' : ''}`}
                  />
                  {video.mediaType?.startsWith('video/') ? (
                    <>
                      <video
                        src={video.mediaUrl}
                        autoPlay
                        loop
                        muted
                        defaultMuted
                        playsInline
                        preload="metadata"
                        className="absolute inset-0 h-full w-full object-cover md:hidden"
                        onLoadedMetadata={(event) => {
                          startMutedPreview(event.currentTarget);
                          const id = String(vid);
                          if (!id || durationLabel) return;
                          const label = formatDuration(event.currentTarget.duration);
                          if (!label) return;
                          setDurationOverrides((prev) => (prev[id] ? prev : { ...prev, [id]: label }));
                        }}
                        onCanPlay={(event) => startMutedPreview(event.currentTarget)}
                      />
                      <video
                        src={video.mediaUrl}
                        preload="metadata"
                        className="hidden"
                        onLoadedMetadata={(event) => {
                          const id = String(vid);
                          if (!id || durationLabel) return;
                          const label = formatDuration(event.currentTarget.duration);
                          if (!label) return;
                          setDurationOverrides((prev) => (prev[id] ? prev : { ...prev, [id]: label }));
                        }}
                      />
                    </>
                  ) : null}
                  {durationLabel ? (
                    <span className="absolute top-2 right-2 text-xs font-semibold bg-black/80 text-white px-2 py-0.5 rounded">
                      {durationLabel}
                    </span>
                  ) : null}
                </div>
                <div className="mt-3">
                  <p className="font-semibold text-emerald-50 leading-snug line-clamp-2">{video.title}</p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-emerald-200/70">
                    <span className="text-sm text-emerald-200/70">{channelName}</span>
                    <span className="text-xs text-emerald-200/60">
                      {video.viewCount ?? 0} views • {formatDistanceToNow(new Date(video.createdAt || Date.now()), { addSuffix: true })}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-emerald-200/60">
                    <span className="text-xs text-emerald-200/50">
                      {video.commentCount ?? 0} comments
                    </span>
                    <span className="text-xs text-emerald-200/60">
                      Yay {video.yayCount ?? 0} • Nay {video.nayCount ?? 0}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
