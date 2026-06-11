'use client';

import clsx from 'clsx';
import { ENABLE_PRESENCE } from '@/lib/flags';
import { API_URL } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { useAssociatesStore } from '@/store/associates';
import { usePresenceStore } from '@/store/presence';

interface AvatarProps {
  src?: string | null;
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  className?: string;
  userId?: string | null;
}

function normalizeAvatarSrc(src?: string | null): string | null {
  const s = typeof src === 'string' ? src.trim() : '';
  if (!s) return null;
  if (s.startsWith('http://') || s.startsWith('https://') || s.startsWith('data:') || s.startsWith('blob:')) {
    return s;
  }
  if (s.startsWith('/')) return s;
  // Most API payloads store avatars as a backend-relative path (e.g. "uploads/...").
  // Prefix with the API origin (not /api/v1) so we don't accidentally request it from the frontend origin.
  const apiOrigin = API_URL.replace(/\/api\/v1\/?$/, '');
  return `${apiOrigin}/${s.replace(/^\/+/, '')}`;
}

export function Avatar({ src, name, size = 'md', className, userId }: AvatarProps) {
  const fallback = '/users/anonymous_green.png';
  const imageSrc = normalizeAvatarSrc(src) ?? fallback;

  // Presence dot: only for associates, behind a feature flag.
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const associateMap = useAssociatesStore((s) => s.associateMap);
  const { onlineMap, syncState } = usePresenceStore();

  const uid = userId ? String(userId).trim() : '';
  const isAssociate = Boolean(ENABLE_PRESENCE && isAuthenticated && uid && associateMap[uid]);
  const showDot = Boolean(isAssociate);

  const dotColorClass =
    syncState !== 'synced' ? 'bg-primary' : onlineMap[uid] ? 'bg-green-500' : 'bg-red-500';

  return (
    <span className="relative inline-block">
      <img
        src={imageSrc}
        alt={name || 'User avatar'}
        suppressHydrationWarning
        loading="lazy"
        decoding="async"
        onError={(e) => {
          const img = e.currentTarget;
          if (img.src.endsWith(fallback)) return;
          img.src = fallback;
        }}
        className={clsx(
          'rounded-full object-cover',
          size === 'sm' && 'w-8 h-8',
          size === 'md' && 'w-10 h-10',
          size === 'lg' && 'w-12 h-12',
          size === 'xl' && 'w-24 h-24',
          size === 'full' && 'w-full h-full',
          className
        )}
      />
      {showDot ? (
        <span
          className={clsx(
            'absolute -left-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-background shadow-sm',
            dotColorClass
          )}
          aria-hidden="true"
        />
      ) : null}
    </span>
  );
}
