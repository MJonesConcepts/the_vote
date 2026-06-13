'use client';

type EmbedFrameProps = {
  src: string;
  title?: string;
  className?: string;
  iframeClassName?: string;
};

function withYoutubeParams(src: string) {
  try {
    const url = new URL(src);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (!host.includes('youtube.com') && host !== 'youtu.be') return src;

    url.searchParams.set('controls', '1');
    url.searchParams.set('playsinline', '1');
    url.searchParams.set('rel', '0');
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
  const playerSrc = withYoutubeParams(src);
  const frameClassName = `${className} ${iframeClassName} pointer-events-auto block border-0`;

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
