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

function withYoutubeParams(src: string) {
  try {
    const url = new URL(src);
    url.searchParams.set('controls', '1');
    url.searchParams.set('playsinline', '1');
    url.searchParams.set('rel', '0');
    url.searchParams.set('enablejsapi', '1');
    if (typeof window !== 'undefined') {
      url.searchParams.set('origin', window.location.origin);
    }
    return url.toString();
  } catch {
    return src;
  }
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
  const playerRef = useRef<any>(null);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const playerSrc = youtubeId ? withYoutubeParams(src) : src;
  const watchUrl = youtubeId ? `https://www.youtube.com/watch?v=${youtubeId}` : null;

  useEffect(() => {
    if (!youtubeId) return;
    let cancelled = false;

    loadYoutubeApi().then((YT) => {
      if (cancelled || !YT?.Player || playerRef.current) return;
      playerRef.current = new YT.Player(iframeId, {
        events: {
          onReady: (event: any) => {
            if (cancelled) return;
            setIsReady(true);
            setIsMuted(event.target.isMuted?.() ?? true);
          },
          onStateChange: (event: any) => {
            if (cancelled) return;
            setIsPlaying(event.data === YT.PlayerState.PLAYING);
            setIsMuted(event.target.isMuted?.() ?? true);
          },
        },
      });
    });

    return () => {
      cancelled = true;
      playerRef.current?.destroy?.();
      playerRef.current = null;
    };
  }, [iframeId, youtubeId]);

  const handlePlayPause = () => {
    if (!isReady) return;
    if (isPlaying) {
      playerRef.current?.pauseVideo?.();
    } else {
      playerRef.current?.playVideo?.();
    }
  };

  const handleMuteToggle = () => {
    if (!isReady) return;
    if (isMuted) {
      playerRef.current?.unMute?.();
      playerRef.current?.setVolume?.(100);
      setIsMuted(false);
    } else {
      playerRef.current?.mute?.();
      setIsMuted(true);
    }
  };

  return (
    <div className="overflow-hidden rounded-xl bg-[#040b08]">
      <div className={`${className} relative overflow-hidden`}>
        <iframe
          id={youtubeId ? iframeId : undefined}
          src={playerSrc}
          className={iframeClassName}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          title={title}
        />
      </div>
      {youtubeId ? (
        <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-black px-2 py-2 text-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-50"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                handlePlayPause();
              }}
              disabled={!isReady}
              aria-label={isPlaying ? 'Pause YouTube video' : 'Play YouTube video'}
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-50"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                handleMuteToggle();
              }}
              disabled={!isReady}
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
              className="inline-flex h-9 items-center gap-2 rounded-full bg-white/10 px-3 text-xs font-medium hover:bg-white/20"
              onClick={(event) => event.stopPropagation()}
            >
              <ExternalLink className="h-4 w-4" />
              YouTube
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
