'use client';

import { X } from 'lucide-react';
import type { PastedMedia } from '@/lib/mediaPaste';

interface Props {
  media: PastedMedia;
  onRemove: () => void;
}

export default function MediaPastePreview({ media, onRemove }: Props) {
  return (
    <div className="relative mt-2 rounded-xl overflow-hidden border border-border bg-muted/30">
      <button
        type="button"
        onClick={onRemove}
        className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 flex items-center justify-center text-white transition-all"
        aria-label="Remove media"
      >
        <X className="w-3.5 h-3.5" />
      </button>

      {media.type === 'image' && (
        <img
          src={media.url}
          alt=""
          className="w-full max-h-72 object-contain bg-black/10"
          loading="lazy"
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
        />
      )}

      {media.type === 'video' && (
        <video
          src={media.url}
          controls
          muted
          playsInline
          className="w-full max-h-72 bg-black"
        />
      )}

      {media.type === 'embed' && media.embedUrl && (
        <div className="relative w-full" style={{ paddingBottom: '56.25%' }}>
          <iframe
            src={media.embedUrl}
            className="absolute inset-0 w-full h-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            title="Embedded media"
          />
        </div>
      )}

      <p className="px-3 py-1.5 text-xs text-muted-foreground truncate">{media.url}</p>
    </div>
  );
}
