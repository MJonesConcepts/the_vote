'use client';

import {
  type FeedItem as FeedItemType,
  type Post,
  type Primer,
  type Proposition,
} from '@/lib/api';

import PostCard from './PostCard';
import { PrimerCard } from './PrimerCard';
import { PropositionCard } from './PropositionCard';

interface FeedItemProps {
  item: FeedItemType;

  // ✅ added so FeedPage can update/remove without stale state
  onPostUpdate?: (post: Post) => void;
  onPostRemove?: () => void;
}

function normalizeType(t: unknown): 'POST' | 'PRIMER' | 'PROPOSITION' | null {
  if (!t) return null;
  const s = String(t).toUpperCase();
  if (s === 'POST') return 'POST';
  if (s === 'PRIMER') return 'PRIMER';
  if (s === 'PROPOSITION') return 'PROPOSITION';
  return null;
}

export function FeedItem({ item, onPostUpdate, onPostRemove }: FeedItemProps) {
  const payload: any =
    (item as any).item ??
    (item as any).data ??
    (() => {
      const { type, createdAt, ...rest } = item as any;
      return rest;
    })();

  const t = normalizeType((item as any).type);

  if (!t || !payload) {
    console.warn('FeedItem: Invalid feed item', item);
    return null;
  }

  switch (t) {
    case 'POST':
      return (
        <PostCard
          post={payload as Post}
          onUpdate={onPostUpdate}
          onRemove={() => onPostRemove?.()}
        />
      );

    case 'PRIMER':
      return <PrimerCard primer={payload as Primer} />;

    case 'PROPOSITION':
      return <PropositionCard proposition={payload as Proposition} />;

    default:
      return null;
  }
}
