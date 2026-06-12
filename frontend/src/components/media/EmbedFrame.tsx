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
  className = 'w-full max-h-[350px] bg-[#040b08] flex items-center justify-center',
  iframeClassName = 'w-full h-[350px]',
}: EmbedFrameProps) {
  const playerSrc = withYoutubeParams(src);

  return (
    <div className="overflow-hidden rounded-xl bg-[#040b08]">
      <div className={`${className} relative overflow-hidden`}>
        <iframe
          src={playerSrc}
          className={iframeClassName}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          title={title}
        />
      </div>
    </div>
  );
}
