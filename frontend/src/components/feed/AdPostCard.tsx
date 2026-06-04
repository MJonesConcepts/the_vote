'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { ExternalLink } from 'lucide-react';
import { Card, Button } from '@/components/ui';
import ImageGroup from '@/components/media/ImageGroup';
import ExpandableText from '@/components/text/ExpandableText';
import { adposts, API_URL, type AdPost } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import AdPostActionsMenu from './AdPostActionsMenu';

type Props = {
  ad: AdPost;
};

export default function AdPostCard({ ad }: Props) {
  const { user } = useAuthStore();
  const [isInView, setIsInView] = useState(true);
  const [viewed, setViewed] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const mediaContainerRef = useRef<HTMLDivElement | null>(null);
  const mediaRef = useRef<HTMLMediaElement | null>(null);

  const adId = String((ad as any)?._id ?? ad.id ?? '');
  const isAuthor = !!user?.id && !!ad.author?.id && user.id === ad.author.id;

  const timeAgo = useMemo(() => {
    const raw = (ad as any)?.createdAt;
    if (!raw) return 'just now';
    const d = new Date(String(raw));
    if (Number.isNaN(d.getTime())) return 'just now';
    return formatDistanceToNow(d, { addSuffix: true });
  }, [ad]);

  const stripUrls = (input?: string | null) => {
    if (!input) return '';
    const urlRegex = /https?:\/\/\S+/gi;
    return input.replace(urlRegex, '').replace(/\s{2,}/g, ' ').trim();
  };

  const stripUrlsFromContent = (content?: string | null) => {
    if (!content) return '';
    try {
      const parsed = JSON.parse(content);
      if (parsed?.type === 'richtext') {
        const html =
          typeof parsed.html === 'string' ? parsed.html.replace(/https?:\/\/\S+/gi, '') : '';
        const text = typeof parsed.text === 'string' ? stripUrls(parsed.text) : '';
        return JSON.stringify({ ...parsed, html, text });
      }
    } catch {
      // ignore
    }
    return stripUrls(content);
  };

  const displayContent = stripUrlsFromContent(ad.content ?? '');

  const mediaUrls = ad.mediaUrls ?? [];
  const mediaTypes = ad.mediaTypes ?? [];
  const contentUrl =
    typeof ad.content === 'string'
      ? (ad.content.match(/https?:\/\/[^\s]+/i)?.[0] ?? null)
      : null;
  const firstMedia = mediaUrls[0] ?? contentUrl ?? null;
  const firstMediaType = mediaTypes[0] ?? (contentUrl ? 'link' : undefined);

  const apiOrigin = API_URL.replace(/\/api\/v1$/, '');
  const mediaSrc =
    firstMedia
      ? firstMedia.startsWith('http') || firstMedia.startsWith('data:')
        ? firstMedia
        : `${apiOrigin}${firstMedia.startsWith('/') ? '' : '/'}${firstMedia}`
      : null;

  const inferType = (url: string | null) => {
    if (!url) return '';
    const lower = url.toLowerCase();
    if (lower.startsWith('data:')) return lower.slice(5, lower.indexOf(';'));
    if (lower.endsWith('.mp4') || lower.endsWith('.webm') || lower.endsWith('.mov')) return 'video';
    if (lower.endsWith('.mp3') || lower.endsWith('.wav') || lower.endsWith('.ogg')) return 'audio';
    return '';
  };

  const resolvedMediaType = firstMediaType || inferType(mediaSrc);
  const isVideo = resolvedMediaType.startsWith('video') || resolvedMediaType === 'video';
  const isAudio = resolvedMediaType.startsWith('audio') || resolvedMediaType === 'audio';

  const getEmbed = (url: string | null) => {
    if (!url) return null;
    try {
      const u = new URL(url);
      const host = u.hostname.replace(/^www\./, '').toLowerCase();

      if (host === 'youtu.be' || host.includes('youtube.com')) {
        let videoId = '';
        if (host === 'youtu.be') {
          videoId = u.pathname.replace('/', '');
        } else if (u.pathname.startsWith('/embed/')) {
          videoId = u.pathname.split('/embed/')[1] || '';
        } else if (u.pathname.startsWith('/shorts/')) {
          videoId = u.pathname.split('/shorts/')[1] || '';
        } else {
          videoId = u.searchParams.get('v') || '';
        }
        if (!videoId) return null;
        return {
          provider: 'youtube',
          src: `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&playsinline=1`,
        };
      }

      if (host.includes('facebook.com') || host === 'fb.watch') {
        return {
          provider: 'facebook',
          src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&width=560`,
        };
      }

      return null;
    } catch {
      return null;
    }
  };

  const embed = getEmbed(mediaSrc);
  const embedSrc = embed ? (isInView ? embed.src : 'about:blank') : null;
  const isLink = firstMediaType === 'link';

  const resolvedMediaEntries = mediaUrls.map((raw, idx) => {
    const src =
      raw.startsWith('http') || raw.startsWith('data:')
        ? raw
        : `${apiOrigin}${raw.startsWith('/') ? '' : '/'}${raw}`;
    const type = mediaTypes[idx] || inferType(src);
    return { src, type };
  });
  const imageItems = resolvedMediaEntries
    .filter((item) => String(item.type).startsWith('image'))
    .map((item) => ({ src: item.src }));
  const hasImageGroup = imageItems.length > 1;

  useEffect(() => {
    const container = cardRef.current;
    if (!container) return;

    const getScrollParent = (el: HTMLElement | null): HTMLElement | null => {
      let node = el?.parentElement ?? null;
      while (node) {
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') {
          return node;
        }
        node = node.parentElement;
      }
      return null;
    };

    const root = getScrollParent(container);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsInView(entry.isIntersecting);
        if (!entry.isIntersecting && mediaRef.current) {
          mediaRef.current.muted = true;
        }
        if (entry.isIntersecting && !viewed && adId) {
          setViewed(true);
          adposts.recordEvent(adId, 'VIEW').catch(() => null);
        }
      },
      { root, threshold: 0.2 }
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, [adId, viewed]);

  const handleAdClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (adId) adposts.recordEvent(adId, 'CLICK').catch(() => null);
  };

  return (
    <div ref={cardRef}>
    <Card className="p-4">
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="inline-flex items-center rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
            Sponsored
          </div>
          <div className="text-sm text-muted-foreground mt-1">{timeAgo}</div>
        </div>
        <AdPostActionsMenu adPostId={adId} isAuthor={isAuthor} />
      </div>

      {ad.title && <div className="text-lg font-semibold text-foreground mb-2">{ad.title}</div>}

      <p className="mb-4 text-foreground">
        <ExpandableText text={displayContent ?? ''} />
      </p>

      {mediaSrc && (
        <div ref={mediaContainerRef} className="mb-4 rounded-xl overflow-hidden">
          {hasImageGroup ? (
            <ImageGroup images={imageItems} />
          ) : embed ? (
            <div className="w-full max-h-[350px] bg-[#040b08] flex items-center justify-center">
              <iframe
                src={embedSrc ?? ''}
                className="w-full h-[350px]"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                title="Embedded media"
              />
            </div>
          ) : isVideo ? (
            <div className="w-full max-h-[350px] bg-[#040b08] flex items-center justify-center">
              <video
                src={mediaSrc}
                controls
                muted
                autoPlay
                playsInline
                loop
                ref={mediaRef as React.RefObject<HTMLVideoElement>}
                className="w-full max-h-[350px] object-contain"
              />
            </div>
          ) : isAudio ? (
            <audio
              ref={mediaRef as React.RefObject<HTMLAudioElement>}
              src={mediaSrc}
              controls
              className="w-full"
            />
          ) : isLink ? (
            <a
              href={mediaSrc}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center rounded-full border border-border bg-muted/40 px-3 py-1 text-xs text-foreground hover:bg-muted transition-colors"
            >
              Open link
            </a>
          ) : (
            <img
              src={mediaSrc}
              alt="Ad media"
              className="w-full max-h-96 object-cover"
              onError={(e) => {
                console.error('Image failed to load:', mediaSrc);
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          )}
        </div>
      )}

      {ad.linkUrl && (
        <Button
          type="button"
          onClick={(e) => {
            handleAdClick(e);
            window.open(ad.linkUrl as string, '_blank', 'noreferrer');
          }}
          className="inline-flex items-center gap-2"
        >
          Visit Sponsor
          <ExternalLink className="w-4 h-4" />
        </Button>
      )}
    </Card>
    </div>
  );
}
