'use client';

import {
  type FeedItem as FeedItemType,
  type Post,
  type Primer,
  type Draft,
  type Proposition,
  type AdPost,
} from '@/lib/api';

import PostCard from './PostCard';
import { PrimerCard } from './PrimerCard';
import { DraftCard } from './DraftCard';
import { PropositionCard } from './PropositionCard';
import AdPostCard from './AdPostCard';

interface FeedItemProps {
  item: FeedItemType;

  // ✅ added so FeedPage can update/remove without stale state
  onPostUpdate?: (post: Post) => void;
  onItemUpdate?: (item: Post | Primer | Draft | Proposition | AdPost) => void;
  onPostRemove?: () => void;
  onItemRemove?: () => void;
}

function normalizeType(t: unknown): 'POST' | 'PRIMER' | 'DRAFT' | 'PROPOSITION' | 'ADPOST' | null {
  if (!t) return null;
  const s = String(t).toUpperCase();
  if (s === 'POST') return 'POST';
  if (s === 'PRIMER') return 'PRIMER';
  if (s === 'DRAFT') return 'DRAFT';
  if (s === 'PROPOSITION') return 'PROPOSITION';
  if (s === 'ADPOST') return 'ADPOST';
  return null;
}

export function FeedItem({ item, onPostUpdate, onItemUpdate, onPostRemove, onItemRemove }: FeedItemProps) {
  const basePayload: any =
    (item as any).data ??
    (item as any).item?.data ??
    (item as any).item ??
    (item as any).payload ??
    (item as any).proposition ??
    (() => {
      const { type, createdAt, ...rest } = item as any;
      return rest;
    })();
  const payload: any = basePayload
    ? {
        ...basePayload,
        hasYayed: basePayload.hasYayed ?? (item as any).hasYayed,
        hasNayed: basePayload.hasNayed ?? (item as any).hasNayed,
        hasBookmarked: basePayload.hasBookmarked ?? (item as any).hasBookmarked,
      }
    : basePayload;

  const t = normalizeType((item as any).type);

  if (!t || !payload) {
    console.warn('FeedItem: Invalid feed item', item);
    return null;
  }

  
  if (t === 'PROPOSITION') {
    const p = payload as any;

    const normalized: Proposition = {
      ...(p as Proposition),
      options: Array.isArray(p.options) ? p.options : [],
      author: p.author ?? {
        id: 'anonymous',
        username: 'anonymous',
        displayName: 'Anonymous',
        avatar: null,
      },
      userVote:
        p.userVote ??
        (p.hasVoted && p.userVoteOptionId
          ? { optionId: p.userVoteOptionId, isAnonymous: false }
          : null),

      result: typeof p.result === 'boolean' ? p.result : p.status === 'CLOSED',
      hasYayed: !!p.hasYayed,
      hasNayed: !!p.hasNayed,
      totalVotes: typeof p.totalVotes === 'number' ? p.totalVotes : 0,
      yayCount: typeof p.yayCount === 'number' ? p.yayCount : 0,
      nayCount: typeof p.nayCount === 'number' ? p.nayCount : 0,
      commentCount: typeof p.commentCount === 'number' ? p.commentCount : 0,
      viewCount: typeof p.viewCount === 'number' ? p.viewCount : 0,
    };

    return <PropositionCard proposition={normalized} onUpdate={(updated) => onItemUpdate?.(updated)} />;
  }

  switch (t) {
    case 'POST':
      return (
        <PostCard
          post={payload as Post}
          onUpdate={(updated) => {
            onPostUpdate?.(updated);
            onItemUpdate?.(updated);
          }}
          onRemove={() => {
            onPostRemove?.();
            onItemRemove?.();
          }}
        />
      );

    case 'PRIMER':
      return (
        <PrimerCard
          primer={payload as Primer}
          onUpdate={(updated) => onItemUpdate?.(updated)}
          onRemove={() => onItemRemove?.()}
        />
      );

    case 'DRAFT':
      return (
        <DraftCard
          draft={payload as Draft}
          onUpdate={(updated) => onItemUpdate?.(updated)}
          onRemove={() => onItemRemove?.()}
        />
      );

    case 'ADPOST':
      return <AdPostCard ad={payload as AdPost} />;

    default:
      return null;
  }
}
