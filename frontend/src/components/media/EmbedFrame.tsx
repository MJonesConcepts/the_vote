'use client';

import { useState } from 'react';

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

    if (host === 'youtu.be') {
      return url.pathname.split('/').filter(Boolean)[0] ?? null;
    }

    if (!host.includes('youtube.com')) return null;

    if (url.pathname.startsWith('/embed/')) {
      return url.pathname.split('/').filter(Boolean)[1] ?? null;
    }

    if (url.pathname.startsWith('/shorts/')) {
      return url.pathname.split('/').filter(Boolean)[1] ?? null;
    }

    return url.searchParams.get('v');
  } catch {
    return null;
  }
}

function withYoutubeParams(src: string, activated = false) {
  try {
    const url = new URL(src);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (!host.includes('youtube.com') && host !== 'youtu.be') return src;

    url.searchParams.set('controls', '1');
    url.searchParams.set('playsinline', '1');
    url.searchParams.set('rel', '0');
    if (activated) url.searchParams.set('autoplay', '1');
    return url.toString();
  } catch {
    return src;
  }
}

export default function EmbedFrame({
  src,
  title = 'Embedded media',
  className = '',
  iframeClassName = 'w-full h-[350px] bg-[#040b08] rounded-xl',
}: EmbedFrameProps) {
  const [activated, setActivated] = useState(false);
  const youtubeId = getYoutubeId(src);
  const isYoutube = Boolean(youtubeId);
  const playerSrc = withYoutubeParams(src, activated);
  const frameClassName = `${className} ${iframeClassName} pointer-events-auto block border-0`;

  if (isYoutube && !activated) {
    const thumbnailSrc = `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;

    return (
      <button
        type="button"
        className={`${className} ${iframeClassName} relative block overflow-hidden border-0 bg-[#040b08] p-0 text-white`}
        aria-label={`Play ${title}`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setActivated(true);
        }}
      >
        <img
          src={thumbnailSrc}
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover"
          loading="lazy"
        />
        <span className="absolute inset-0 bg-black/25" aria-hidden="true" />
        <span
          className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#30AD08] text-white shadow-lg shadow-black/30"
          aria-hidden="true"
        >
          <span className="ml-1 h-0 w-0 border-y-[14px] border-l-[22px] border-y-transparent border-l-current" />
        </span>
      </button>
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
