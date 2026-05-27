'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { Hash, RefreshCw } from 'lucide-react';
import { clsx } from 'clsx';
import { Card, Button } from '@/components/ui';
import { FeedItem } from '@/components/feed';
import { feed, type FeedItem as FeedItemType } from '@/lib/api';

export default function HashtagFeedClient() {
  const params = useParams();
  const tag = (params.tag as string) ?? '';

  const [items, setItems] = useState<FeedItemType[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [hasMore, setHasMore] = useState(true);

  // refs that IntersectionObserver depends on (prevents stale closures)
  const pageRef = useRef(1);
  const loadingRef = useRef(false);
  const hasMoreRef = useRef(true);
  const observerTarget = useRef<HTMLDivElement | null>(null);

  const loadFeed = useCallback(
    async (pageNum: number, append = false) => {
      if (!tag) return;
      if (loadingRef.current) return;

      loadingRef.current = true;
      setIsLoading(true);

      try {
        const response = await feed.getHashtag(tag, pageNum, 20);

        const newItems = response?.data ?? [];

        if (append) {
          setItems((prev) => [...prev, ...newItems]);
        } else {
          setItems(newItems);
        }

        const hasNext = response?.pagination?.hasNext ?? response?.pagination?.hasMore ?? false;
        const moreAvailable = hasNext && newItems.length > 0;

        setHasMore(moreAvailable);
        hasMoreRef.current = moreAvailable;
      } catch (error) {
        console.error('Failed to load feed:', error);
        setHasMore(false);
        hasMoreRef.current = false;
      } finally {
        setIsLoading(false);
        setIsInitialLoad(false);
        loadingRef.current = false;
      }
    },
    [tag]
  );

  // Reset + initial load whenever tag changes
  useEffect(() => {
    pageRef.current = 1;
    hasMoreRef.current = true;
    setHasMore(true);
    setItems([]);
    setIsInitialLoad(true);

    loadFeed(1, false);
  }, [tag, loadFeed]);

  // Infinite scroll observer
  useEffect(() => {
    const target = observerTarget.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        if (!hasMoreRef.current) return;
        if (loadingRef.current) return;

        pageRef.current += 1;
        loadFeed(pageRef.current, true);
      },
      { threshold: 0.1, rootMargin: '100px' }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [loadFeed]);

  const refresh = () => {
    pageRef.current = 1;
    hasMoreRef.current = true;
    setHasMore(true);
    setItems([]);
    setIsInitialLoad(true);
    loadFeed(1, false);
  };

  const handleItemUpdate = (updated: any) => {
    const updatedId = String(updated?.id ?? updated?._id ?? '');
    if (!updatedId) return;

    setItems((prev) =>
      prev.map((item) => {
        const payload: any = (item as any).data ?? item;
        const itemId = String(payload?.id ?? (item as any).id ?? payload?._id ?? '');
        if (itemId !== updatedId) return item;

        return {
          ...(item as any),
          id: updatedId,
          data: { ...(payload ?? {}), ...updated, id: updatedId },
        } as FeedItemType;
      })
    );
  };

  const handleItemRemove = (id: string) => {
    setItems((prev) =>
      prev.filter((item) => {
        const payload: any = (item as any).data ?? item;
        const itemId = String(payload?.id ?? (item as any).id ?? payload?._id ?? '');
        return itemId !== id;
      })
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center">
            <Hash className="w-6 h-6 text-muted-foreground" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">#{tag}</h1>
            <p className="text-muted-foreground">{items.length} posts</p>
          </div>
        </div>

        <button
          onClick={refresh}
          className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
          disabled={isLoading}
        >
          <RefreshCw className={clsx('w-5 h-5', isLoading && 'animate-spin')} />
        </button>
      </div>

      {/* Feed items */}
      {isInitialLoad && items.length === 0 ? (
        <div className="space-y-6">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-muted" />
                <div className="space-y-2">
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
        <Card className="text-center py-12">
          <Hash className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">No posts with #{tag} yet</p>
        </Card>
      ) : (
        <div className="space-y-6">
          {items.map((item, index) => {
            const itemId =
              'data' in item && item.data ? (item.data as any).id : (item as any).id;

            if (!itemId) return null;

            return (
              <div
                key={`${item.type}-${itemId}-${index}`}
                style={{ animationDelay: `${index * 0.05}s` }}
              >
                <FeedItem
                  item={item}
                  onItemUpdate={handleItemUpdate}
                  onItemRemove={() => handleItemRemove(String(itemId))}
                />
              </div>
            );
          })}

          {/* Observer target */}
          <div ref={observerTarget} className="h-20 flex items-center justify-center">
            {isLoading && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                <span className="text-sm">Loading more...</span>
              </div>
            )}

            {!hasMore && items.length > 0 && (
              <p className="text-sm text-muted-foreground">You’ve reached the end</p>
            )}
          </div>

          {/* Optional fallback button (if you want it) */}
          {hasMore && !isLoading && (
            <div className="flex justify-center pt-2">
              <Button variant="secondary" onClick={() => loadFeed(pageRef.current + 1, true)}>
                Load more
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
