'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Pause, Play, Volume2, VolumeX } from 'lucide-react';

type EmbedFrameProps = {
  src: string;
  title?: string;
  className?: string;
  iframeClassName?: string;
};

type YoutubePlayer = {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  destroy: () => void;
};

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLIFrameElement,
        options: {
          events?: {
            onReady?: (event: { target: YoutubePlayer }) => void;
            onStateChange?: (event: { data: number; target: YoutubePlayer }) => void;
          };
        }
      ) => YoutubePlayer;
      PlayerState?: {
        PLAYING: number;
        PAUSED: number;
        ENDED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
    __iswiYouTubeApiPromise?: Promise<void>;
  }
}

function getYoutubeId(src: string) {
  try {
    const url = new URL(src);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') return url.pathname.split('/').filter(Boolean)[0] ?? null;
    if (!host.includes('youtube.com')) return null;
    if (url.pathname.startsWith('/embed/')) return url.pathname.split('/').filter(Boolean)[1] ?? null;
    if (url.pathname.startsWith('/shorts/')) return url.pathname.split('/').filter(Boolean)[1] ?? null;

    return url.searchParams.get('v');
  } catch {
    return null;
  }
}

function getYoutubeFlag(src: string, key: string) {
  try {
    const value = new URL(src).searchParams.get(key);
    return value === '1' || value === 'true';
  } catch {
    return false;
  }
}

function withYoutubeParams(src: string, origin = '') {
  try {
    const url = new URL(src);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (!host.includes('youtube.com') && host !== 'youtu.be') return src;

    url.searchParams.set('controls', '0');
    url.searchParams.set('enablejsapi', '1');
    url.searchParams.set('playsinline', '1');
    url.searchParams.set('rel', '0');
    if (origin) url.searchParams.set('origin', origin);
    return url.toString();
  } catch {
    return src;
  }
}

function loadYoutubeApi() {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (window.__iswiYouTubeApiPromise) return window.__iswiYouTubeApiPromise;

  window.__iswiYouTubeApiPromise = new Promise<void>((resolve) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previousReady?.();
      resolve();
    };

    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.body.appendChild(script);
    }
  });

  return window.__iswiYouTubeApiPromise;
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const remainder = whole % 60;
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

export default function EmbedFrame({
  src,
  title = 'Embedded media',
  className = '',
  iframeClassName = 'w-full h-[350px] bg-[#040b08] rounded-xl',
}: EmbedFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const playerRef = useRef<YoutubePlayer | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(() => getYoutubeFlag(src, 'mute'));
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [origin, setOrigin] = useState('');

  const youtubeId = useMemo(() => getYoutubeId(src), [src]);
  const isYoutube = Boolean(youtubeId);
  const playerSrc = useMemo(() => withYoutubeParams(src, origin), [src, origin]);
  const shouldAutoplay = useMemo(() => getYoutubeFlag(src, 'autoplay'), [src]);
  const shouldMute = useMemo(() => getYoutubeFlag(src, 'mute'), [src]);
  const frameClassName = `${className} ${iframeClassName} pointer-events-auto block border-0`;

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    if (!isYoutube) return;

    let cancelled = false;
    setIsReady(false);
    setCurrentTime(0);
    setDuration(0);

    loadYoutubeApi().then(() => {
      if (cancelled || !iframeRef.current || !window.YT?.Player) return;

      playerRef.current?.destroy();
      playerRef.current = new window.YT.Player(iframeRef.current, {
        events: {
          onReady: (event) => {
            if (cancelled) return;
            const player = event.target;
            playerRef.current = player;

            if (shouldMute) player.mute();
            else player.unMute();

            setIsMuted(player.isMuted());
            setDuration(player.getDuration() || 0);
            setIsReady(true);

            if (shouldAutoplay) {
              player.playVideo();
            }
          },
          onStateChange: (event) => {
            if (cancelled) return;
            const playerState = window.YT?.PlayerState;
            if (playerState) {
              setIsPlaying(event.data === playerState.PLAYING);
              if (event.data === playerState.ENDED) setCurrentTime(0);
            }
            setDuration(event.target.getDuration() || 0);
            setIsMuted(event.target.isMuted());
          },
        },
      });
    });

    return () => {
      cancelled = true;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [isYoutube, playerSrc, shouldAutoplay, shouldMute]);

  useEffect(() => {
    if (!isYoutube || !isReady) return;

    const interval = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      if (!isScrubbing) setCurrentTime(player.getCurrentTime() || 0);
      setDuration(player.getDuration() || 0);
      setIsMuted(player.isMuted());

      const playerState = window.YT?.PlayerState;
      if (playerState) {
        setIsPlaying(player.getPlayerState() === playerState.PLAYING);
      }
    }, 500);

    return () => window.clearInterval(interval);
  }, [isYoutube, isReady, isScrubbing]);

  const togglePlayback = () => {
    const player = playerRef.current;
    if (!player) return;

    if (isPlaying) {
      player.pauseVideo();
      setIsPlaying(false);
    } else {
      player.playVideo();
      setIsPlaying(true);
    }
  };

  const toggleMute = () => {
    const player = playerRef.current;
    if (!player) return;

    if (player.isMuted()) {
      player.unMute();
      setIsMuted(false);
    } else {
      player.mute();
      setIsMuted(true);
    }
  };

  const seekTo = (value: string) => {
    const nextTime = Number(value);
    setCurrentTime(nextTime);
    playerRef.current?.seekTo(nextTime, true);
  };

  if (isYoutube && youtubeId) {
    const youtubeUrl = `https://www.youtube.com/watch?v=${youtubeId}`;

    return (
      <div
        className={`${className} ${iframeClassName} relative isolate overflow-hidden bg-[#040b08] text-white`}
        onClick={togglePlayback}
      >
        <iframe
          ref={iframeRef}
          src={playerSrc}
          className="absolute inset-0 h-full w-full border-0 pointer-events-none"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          title={title}
        />

        {!isReady && (
          <div className="absolute inset-0 grid place-items-center bg-[#040b08]/60 text-xs text-white/70">
            Loading video
          </div>
        )}

        <div
          className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-3 pb-3 pt-10"
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <input
            type="range"
            min={0}
            max={Math.max(duration, 1)}
            step={0.1}
            value={Math.min(currentTime, Math.max(duration, 1))}
            onPointerDown={() => setIsScrubbing(true)}
            onPointerUp={() => setIsScrubbing(false)}
            onChange={(event) => seekTo(event.currentTarget.value)}
            className="mb-2 h-1 w-full accent-[#30AD08]"
            aria-label="Video timeline"
            disabled={!isReady}
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlayback}
              className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25 disabled:opacity-50"
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              disabled={!isReady}
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
            </button>

            <button
              type="button"
              onClick={toggleMute}
              className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25 disabled:opacity-50"
              aria-label={isMuted ? 'Unmute video' : 'Mute video'}
              disabled={!isReady}
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <span className="min-w-[5.5rem] text-xs tabular-nums text-white/80">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>

            <a
              href={youtubeUrl}
              target="_blank"
              rel="noreferrer"
              className="ml-auto grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
              aria-label="Open on YouTube"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <iframe
      src={playerSrc}
      className={frameClassName}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
      allowFullScreen
      title={title}
    />
  );
}
