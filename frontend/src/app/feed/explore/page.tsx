'use client';

import { Compass, RefreshCw, TrendingUp } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui';
import { FeedItem } from '@/components/feed';
import { feed, type FeedItem as FeedItemType, type TrendingHashtag } from '@/lib/api';

// Featured propositions for carousel
const featuredPropositions = [
  {
    id: 'Prop: #AP-00101D',
    title: 'Which is the best Hair Do?',
    votes: 1200,
    image: '/thumbnails/prop_thumb_1.png',
  },
  {
    id: 'Prop: #AP-00017D',
    title: 'Should Trump be Arrested?',
    votes: 890,
    image: '/thumbnails/prop_thumb_2.png',
  },
  {
    id: 'Prop: #AP-00026D',
    title: 'What is the all time best Vacation spot?',
    votes: 756,
    image: '/thumbnails/prop_thumb_3.png',
  },
  {
    id: 'Prop: #AP-00109D',
    title: 'Remote vs Office. Which is more efficient',
    votes: 542,
    image: '/thumbnails/prop_thumb_4.png',
  },
  {
    id: 'Prop: #AP-00010D',
    title: 'Will AI be a benefit to humanity despite bad users',
    votes: 923,
    image: '/thumbnails/prop_thumb_5.png',
  },
  {
    id: 'Prop: #AP-00074D',
    title: 'Is climate change a real concern?',
    votes: 1105,
    image: '/thumbnails/prop_thumb_6.png',
  },
];

export default function ExplorePage() {
const getId = (x: any) => String(x?.id ?? x?._id ?? "");

const handlePostUpdate = (updated: any) => {
  const updatedId = getId(updated);
  if (!updatedId) return;

  setItems((prev) =>
    prev.map((it) => {
      if (it.type !== "post") return it;
      if (String(it.id) !== updatedId) return it;

      // IMPORTANT: FeedItem renders `item.data` first, so update that payload.
      return {
        ...it,
        id: updatedId,
        data: { ...(it.data ?? {}), ...updated, id: updatedId },
      };
    })
  );
};

const handlePostRemove = (postId: string) => {
  const id = String(postId);
  setItems((prev) => prev.filter((it) => !(it.type === "post" && String(it.id) === id)));
};

 const { isAuthenticated, user } = useAuthStore();
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const [targetEl, setTargetEl] = useState<HTMLDivElement | null>(null);
  const [time, setTime] = useState('');
  const [items, setItems] = useState<FeedItemType[]>([]);
  const [trending, setTrending] = useState<TrendingHashtag[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);

  // cursor-based infinite feed
  const cursorRef = useRef<string | undefined>(undefined);
  const loadingRef = useRef(false);
  const isAuthenticatedRef = useRef(isAuthenticated);
  const LIMIT = 10;

    // Keep auth ref in sync
  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  // Time update (user location time zone)
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const tz =
        user?.timeZone ||
        Intl.DateTimeFormat().resolvedOptions().timeZone;
      setTime(
        now.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: tz,
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 60000);
    return () => clearInterval(interval);
  }, [user?.timeZone]);

  const loadMore = useCallback(async (reset = false) => {
    if (loadingRef.current) return;

    loadingRef.current = true;
    setIsLoading(true);

    try {
      const cursor = reset ? undefined : cursorRef.current;

      // ✅ THIS is the infinite feed function call
      const res = await feed.getExploreInfinite(cursor, LIMIT);

      const payload = res.data; // { data, cursor, hasMore }
      const newItems = (payload?.data ?? []) as FeedItemType[];

      cursorRef.current = payload?.cursor;

      setItems((prev) => (reset ? newItems : [...prev, ...newItems]));
    } catch (err) {
      console.error('[Explore] loadMore failed:', err);

      // If initial load fails, show empty state; otherwise keep what we have.
      if (reset) setItems([]);
    } finally {
      setIsLoading(false);
      setIsInitialLoad(false);
      loadingRef.current = false;
    }
  }, []);

  // initial load
  useEffect(() => {
    cursorRef.current = undefined;
    setItems([]);
    setIsInitialLoad(true);
    void loadMore(true);

    feed
      .getTrendingHashtags(8)
      .then((res) => setTrending(res.data || []))
      .catch(() => {});
  }, [loadMore]);

  // observer
  useEffect(() => {
    if (!rootEl || !targetEl) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (!first?.isIntersecting) return;
        if (loadingRef.current) return;

        void loadMore(false);
      },
      {
        root: rootEl,
        threshold: 0.1,
        rootMargin: '200px',
      }
    );

    observer.observe(targetEl);
    return () => observer.disconnect();
  }, [rootEl, targetEl, loadMore]);

  const handleRefresh = () => {
    cursorRef.current = undefined;
    setItems([]);
    setIsInitialLoad(true);
    void loadMore(true);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between bg-card h-14 border border-border rounded-lg mb-3 px-2 flex-shrink-0">
        <div className="flex items-center justify-btween gap-40">
          <div className="text-center md:text-left">
            <span className="font-medium text-sm text-primary">Location:</span>
            <p className="font-medium text-foreground text-sm">
              {user?.location || 'Unknown location'} ({time})
            </p>
          </div>
          <div className="flex flex-row items-center justify-btween gap-5 ">
            <div>
              <img src='/nav/trend_a.png' className="w-9 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-primary">Explore</h1>
            </div>
          </div>
          
          <div className="text-center md:text-left hidden md:block">
            <span className="font-medium text-sm text-primary">Theme:</span>
            <p className="font-medium text-foreground text-sm">Light</p>
          </div>
        </div>
        <button
          onClick={handleRefresh}
          disabled={isLoading}
          className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
        >
          <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Trending hashtags */}
      {trending.length > 0 && (
        <Card className="p-4 mb-4 flex-shrink-0">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-5 h-5 text-primary" />
            <h2 className="font-semibold text-foreground">Trending Now</h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {trending.map((t) => (
              <Link
                key={(t as any).id ?? t.tag}
                href={`/feed/hashtag/${t.tag}`}
                className="px-3 py-1.5 bg-muted rounded-lg text-sm text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all"
              >
                #{t.tag}
                <span className="ml-1 text-xs opacity-60">
                  {(t as any).usageCount ?? (t as any).count ?? 0}
                </span>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {/* Feed with Infinite Scroll */}
      <div
        ref={setRootEl}
        className="flex-1 min-h-0 overflow-y-auto scrollbar-hide pr-2"
      >
        <div className="space-y-3">
          {isInitialLoad ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="p-4 animate-pulse">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-full bg-muted" />
                    <div className="space-y-2 flex-1">
                      <div className="h-4 w-32 bg-muted rounded" />
                      <div className="h-3 w-24 bg-muted rounded" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="h-4 w-full bg-muted rounded" />
                    <div className="h-4 w-3/4 bg-muted rounded" />
                  </div>
                </Card>
              ))}
            </div>
          ) : items.length === 0 ? (
            <Card className="p-8 text-center">
              <Compass className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">Nothing to explore yet</p>
              <p className="text-sm text-muted-foreground">Be the first to create content!</p>
            </Card>
          ) : (
            <>
              {items.map((item) => {
                if (!item?.id) return null;

                return (
                  <FeedItem
                    key={`${item.type}-${item.id}`}
                    item={item}
                    onPostUpdate={handlePostUpdate}
                    onPostRemove={() => handlePostRemove(item.id)}
                  />
                );
              })}
            </>
          )}

          {/* Sentinel ALWAYS rendered */}
          <div ref={setTargetEl} className="h-20 flex items-center justify-center">
            {isLoading && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                <span className="text-sm">Loading more...</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
