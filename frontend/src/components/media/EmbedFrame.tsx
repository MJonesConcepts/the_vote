'use client';

import { useMemo, useState } from 'react';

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

function withYoutubeParams(src: string, autoplay: boolean) {
  try {
    const url = new URL(src);
    url.searchParams.set('controls', '1');
    url.searchParams.set('playsinline', '1');
    url.searchParams.set('rel', '0');
    if (autoplay) {
      url.searchParams.set('autoplay', '1');
      url.searchParams.delete('mute');
    }
    return url.toString();
  } catch {
    return src;
  }
}

export default function EmbedFrame({
  src,
  title = 'Embedded media',
  className = 'w-full max-h-[350px] bg-[#040b08] flex items-center justify-center',
  iframeClassName = 'w-full h-[350px]',
}: EmbedFrameProps) {
  const youtubeId = useMemo(() => getYoutubeId(src), [src]);
  const [activated, setActivated] = useState(!youtubeId);
  const playerSrc = youtubeId ? withYoutubeParams(src, activated) : src;
  const thumbnail = youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : null;
  const inactiveButtonClass = iframeClassName.includes('absolute')
    ? 'absolute inset-0 h-full w-full'
    : iframeClassName;

  return (
    <div className={`${className} relative overflow-hidden`}>
      {youtubeId && !activated ? (
        <button
          type="button"
          className={`${inactiveButtonClass} relative z-10 flex items-center justify-center bg-[#040b08] text-white`}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setActivated(true);
          }}
          aria-label="Play YouTube video"
        >
          {thumbnail && (
            <img
              src={thumbnail}
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-80"
            />
          )}
          <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-black/70 text-2xl shadow-lg">
            Play
          </span>
        </button>
      ) : null}
      {activated ? (
        <iframe
          src={playerSrc}
          className={iframeClassName}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          title={title}
        />
      ) : null}
    </div>
  );
}
