'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ExternalLink, Pause, Play, Volume2, VolumeX } from 'lucide-react';

type EmbedFrameProps = {
  src: string;
  title?: string;
  className?: string;
  iframeClassName?: string;
};

function getYoutubeId(src: string) {
  try {
    const url = new URL(src);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (!host.includes('youtube.com') && host !== 'youtu.be') return null;
    if (host === 'youtu.be') return url.pathname.replace('/', '') || null;
    if (url.pathname.startsWith('/embed/')) return url.pathname.split('/embed/')[1]?.split(/[/?#]/)[0] || null;
    if (url.pathname.startsWith('/shorts/')) return url.pathname.split('/shorts/')[1]?.split(/[/?#]/)[0] || null;
    return url.searchParams.get('v');
  } catch {
    return null;
  }
}

function getYoutubeParam(src: string, param: string) {
  try {
    return new URL(src).searchParams.get(param);
  } catch {
    return null;
  }
}

function withYoutubeParams(src: string, origin: string | null) {
  try {
    const url = new URL(src);
    url.searchParams.set('controls', '1');
    url.searchParams.set('playsinline', '1');
    url.searchParams.set('rel', '0');
    url.searchParams.set('enablejsapi', '1');
    if (origin) url.searchParams.set('origin', origin);
    return url.toString();
  } catch {
    return src;
  }
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const wholeSeconds = Math.floor(seconds);
  const minutes = Math.floor(wholeSeconds / 60);
  const remainingSeconds = wholeSeconds % 60;
  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
}

let youtubeApiPromise: Promise<any> | null = null;

function loadYoutubeApi() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const existing = (window as any).YT?.Player;
  if (existing) return Promise.resolve((window as any).YT);
  if (youtubeApiPromise) return youtubeApiPromise;

  youtubeApiPromise = new Promise((resolve) => {
    const previousReady = (window as any).onYouTubeIframeAPIReady;
    (window as any).onYouTubeIframeAPIReady = () => {
      previousReady?.();
      resolve((window as any).YT);
    };

    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(script);
    }
  });

  return youtubeApiPromise;
}

export default function EmbedFrame({
  src,
  title = 'Embedded media',
  className = 'w-full max-h-[350px] bg-[#040b08] flex items-center justify-center',
  iframeClassName = 'w-full h-[350px]',
}: EmbedFrameProps) {
  const youtubeId = useMemo(() => getYoutubeId(src), [src]);
  const reactId = useId();
  const iframeId = `youtube-embed-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const playerRef = useRef<any>(null);
  const [origin, setOrigin] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const isScrubbingRef = useRef(false);
  const playerSrc = youtubeId ? (origin ? withYoutubeParams(src, origin) : 'about:blank') : src;
  const watchUrl = youtubeId ? `https://www.youtube.com/watch?v=${youtubeId}` : null;

  useEffect(() => {
    if (typeof window !== 'undefined') setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    if (!youtubeId) return;
    setIsPlaying(getYoutubeParam(src, 'autoplay') === '1');
    setIsMuted(getYoutubeParam(src, 'mute') !== '0');
  }, [src, youtubeId]);

  useEffect(() => {
    if (!youtubeId || !origin) return;
    let cancelled = false;

    loadYoutubeApi().then((YT) => {
      if (cancelled || !YT?.Player || playerRef.current) return;
      playerRef.current = new YT.Player(iframeId, {
        events: {
          onReady: (event: any) => {
            if (cancelled) return;
            setIsReady(true);
            setIsMuted(event.target.isMuted?.() ?? true);
            setDuration(Number(event.target.getDuration?.() ?? 0));
            setCurrentTime(Number(event.target.getCurrentTime?.() ?? 0));
          },
          onStateChange: (event: any) => {
            if (cancelled) return;
            setIsPlaying(event.data === YT.PlayerState.PLAYING);
            setIsMuted(event.target.isMuted?.() ?? true);
            setDuration(Number(event.target.getDuration?.() ?? 0));
            if (!isScrubbingRef.current) {
              setCurrentTime(Number(event.target.getCurrentTime?.() ?? 0));
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
      playerRef.current?.destroy?.();
      playerRef.current = null;
    };
  }, [iframeId, origin, youtubeId]);

  useEffect(() => {
    if (!youtubeId) return;
    const interval = window.setInterval(() => {
      const player = playerRef.current;
      if (!player || isScrubbingRef.current) return;
      const nextDuration = Number(player.getDuration?.() ?? 0);
      const nextTime = Number(player.getCurrentTime?.() ?? 0);
      if (Number.isFinite(nextDuration) && nextDuration > 0) setDuration(nextDuration);
      if (Number.isFinite(nextTime)) setCurrentTime(nextTime);
    }, 500);

    return () => window.clearInterval(interval);
  }, [youtubeId]);

  const sendYoutubeCommand = (func: string, args: unknown[] = []) => {
    const iframeWindow = iframeRef.current?.contentWindow;
    if (!iframeWindow) return;
    iframeWindow.postMessage(
      JSON.stringify({
        event: 'command',
        func,
        args,
      }),
      'https://www.youtube.com'
    );
  };

  const handlePlayPause = () => {
    if (isPlaying) {
      sendYoutubeCommand('pauseVideo');
      playerRef.current?.pauseVideo?.();
      setIsPlaying(false);
    } else {
      sendYoutubeCommand('playVideo');
      playerRef.current?.playVideo?.();
      setIsPlaying(true);
    }
  };

  const handleMuteToggle = () => {
    if (isMuted) {
      sendYoutubeCommand('unMute');
      sendYoutubeCommand('setVolume', [100]);
      playerRef.current?.unMute?.();
      playerRef.current?.setVolume?.(100);
      setIsMuted(false);
    } else {
      sendYoutubeCommand('mute');
      playerRef.current?.mute?.();
      setIsMuted(true);
    }
  };

  const handleSeek = (value: number) => {
    const nextTime = Math.max(0, Math.min(duration || value, value));
    setCurrentTime(nextTime);
    sendYoutubeCommand('seekTo', [nextTime, true]);
    playerRef.current?.seekTo?.(nextTime, true);
  };

  return (
    <div className="overflow-hidden rounded-xl bg-[#040b08]">
      <div className={`${className} relative overflow-hidden`}>
        <iframe
          id={youtubeId ? iframeId : undefined}
          ref={iframeRef}
          src={playerSrc}
          className={iframeClassName}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          title={title}
        />
        {youtubeId ? (
          <>
            <button
              type="button"
              className="absolute inset-0 z-10 cursor-pointer bg-transparent"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                handlePlayPause();
              }}
              aria-label={isPlaying ? 'Pause YouTube video' : 'Play YouTube video'}
            />
            <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col gap-2 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-2 pb-2 pt-10 text-white">
              <div className="flex items-center gap-2">
                <span className="w-10 text-right text-[11px] tabular-nums text-white/90">
                  {formatTime(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={duration || 0}
                  step={0.1}
                  value={Math.min(currentTime, duration || currentTime)}
                  disabled={!isReady || duration <= 0}
                  className="h-6 min-w-0 flex-1 cursor-pointer accent-[#30AD08] disabled:cursor-default disabled:opacity-50"
                  onClick={(event) => event.stopPropagation()}
                  onPointerDown={(event) => {
                    event.stopPropagation();
                    isScrubbingRef.current = true;
                  }}
                  onPointerUp={(event) => {
                    event.stopPropagation();
                    isScrubbingRef.current = false;
                    handleSeek(Number(event.currentTarget.value));
                  }}
                  onChange={(event) => {
                    event.stopPropagation();
                    const nextTime = Number(event.currentTarget.value);
                    setCurrentTime(nextTime);
                    if (!isScrubbingRef.current) handleSeek(nextTime);
                  }}
                  aria-label="Seek YouTube video"
                />
                <span className="w-10 text-[11px] tabular-nums text-white/90">
                  {formatTime(duration)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/60 ring-1 ring-white/20 hover:bg-black/75"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      handlePlayPause();
                    }}
                    aria-label={isPlaying ? 'Pause YouTube video' : 'Play YouTube video'}
                  >
                    {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/60 ring-1 ring-white/20 hover:bg-black/75"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      handleMuteToggle();
                    }}
                    aria-label={isMuted ? 'Unmute YouTube video' : 'Mute YouTube video'}
                  >
                    {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                </div>
                {watchUrl ? (
                  <a
                    href={watchUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center gap-2 rounded-full bg-black/60 px-3 text-xs font-medium ring-1 ring-white/20 hover:bg-black/75"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <ExternalLink className="h-4 w-4" />
                    YouTube
                  </a>
                ) : null}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
