export type PastedMediaType = 'image' | 'video' | 'embed';

export type PastedMedia = {
  url: string;
  type: PastedMediaType;
  embedUrl?: string; // iframe src for embed types
};

const IMAGE_EXT = /\.(jpe?g|png|gif|webp|svg|bmp|avif|tiff?)(\?.*)?$/i;
const VIDEO_EXT = /\.(mp4|webm|ogg|mov|avi)(\?.*)?$/i;

function youtubeEmbed(url: string): string | null {
  const m =
    url.match(/youtube\.com\/watch\?.*v=([^&]+)/) ||
    url.match(/youtu\.be\/([^?&/]+)/);
  return m ? `https://www.youtube.com/embed/${m[1]}` : null;
}

function vimeoEmbed(url: string): string | null {
  const m = url.match(/vimeo\.com\/(\d+)/);
  return m ? `https://player.vimeo.com/video/${m[1]}` : null;
}

/** Returns PastedMedia if the string is a standalone media URL, otherwise null. */
export function detectMedia(raw: string): PastedMedia | null {
  const url = raw.trim();
  if (!url.startsWith('http://') && !url.startsWith('https://')) return null;
  // Must look like a URL (no spaces)
  if (/\s/.test(url)) return null;

  if (IMAGE_EXT.test(url)) return { url, type: 'image' };
  if (VIDEO_EXT.test(url)) return { url, type: 'video' };

  const ytEmbed = youtubeEmbed(url);
  if (ytEmbed) return { url, type: 'embed', embedUrl: ytEmbed };

  const vimeoEmbed_ = vimeoEmbed(url);
  if (vimeoEmbed_) return { url, type: 'embed', embedUrl: vimeoEmbed_ };

  // Facebook video
  if (/facebook\.com\/.+\/videos\/|fb\.watch/.test(url))
    return { url, type: 'embed', embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}` };

  // TikTok
  if (/tiktok\.com\/@.+\/video\//.test(url))
    return { url, type: 'embed', embedUrl: `https://www.tiktok.com/embed/${url.match(/\/video\/(\d+)/)?.[1] ?? ''}` };

  return null;
}

/** Returns the media type to store in mediaTypes[] for a PastedMedia. */
export function pastedMediaMimeType(media: PastedMedia): string {
  if (media.type === 'image') return 'image/url';
  if (media.type === 'video') return 'video/url';
  return 'embed/url';
}
