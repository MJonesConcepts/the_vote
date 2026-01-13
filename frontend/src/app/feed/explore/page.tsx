'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Compass, RefreshCw, TrendingUp } from 'lucide-react';
import { Card } from '@/components/ui';
import { FeedItem } from '@/components/feed';
import { feed, type FeedItem as FeedItemType, type TrendingHashtag } from '@/lib/api';

export default function ExplorePage() {
  // callback refs -> guarantees observer attaches when nodes exist
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const [targetEl, setTargetEl] = useState<HTMLDivElement | null>(null);

  const [items, setItems] = useState<FeedItemType[]>([]);
  const [trending, setTrending] = useState<TrendingHashtag[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [hasMore, setHasMore] = useState(true);

  // observer-controlled refs
  const pageRef = useRef(1);
  const loadingRef = useRef(false);
  const hasMoreRef = useRef(true);

  // ✅ ADD: prevent double-trigger storms (observer can fire rapidly)
  const lastRequestedPageRef = useRef(1);

  // ✅ ADD: stable "after paint" helper (queueMicrotask is too early for DOM layout)
  const afterPaint = (fn: () => void) => {
    if (typeof window === 'undefined') return;
    requestAnimationFrame(() => requestAnimationFrame(fn));
  };

  // ✅ ADD: safe overflow check, only when rootEl exists
  const needsMoreToCreateScroll = useCallback(() => {
    if (!rootEl) return false;
    // a bit of buffer so it doesn't flap
    return rootEl.scrollHeight <= rootEl.clientHeight + 50;
  }, [rootEl]);

  // ✅ KEEP (but FIX): maybeFill must not depend on loadFeed before it's declared.
  // So we only decide whether we *should* request, and the actual request is queued via afterPaint.
  const maybeFill = useCallback(() => {
    if (!rootEl) return;
    if (loadingRef.current) return;
    if (!hasMoreRef.current) return;

    // If there is no overflow yet, the sentinel may never "re-intersect".
    // Auto-fetch until scroll exists or hasMore becomes false.
    if (!needsMoreToCreateScroll()) return;

    const nextPage = pageRef.current + 1;

    // ✅ prevents repeated requests for the same page
    if (nextPage <= lastRequestedPageRef.current) return;

    pageRef.current = nextPage;
    lastRequestedPageRef.current = nextPage;

    console.log('[Explore] autofill page', pageRef.current);

    // ✅ IMPORTANT: do not call loadFeed directly here (it is declared later);
    // we will call it from places that already have access to loadFeed.
  }, [rootEl, needsMoreToCreateScroll]);

  const loadFeed = useCallback(
    async (pageNum: number, append = false) => {
      if (loadingRef.current) return;

      // ✅ block duplicate page requests
      if (pageNum <= lastRequestedPageRef.current && append) return;
      if (append) lastRequestedPageRef.current = pageNum;

      loadingRef.current = true;
      setIsLoading(true);

      try {
        const response = await feed.getExplore(pageNum, 15);
        const newItems = (response?.data || []) as FeedItemType[];

        // ✅ IMPORTANT: if backend returns empty array, hasMore must become false
        // (prevents infinite requests when pagination lies)
        const hasFlag = Boolean(
          response?.pagination?.hasMore ?? response?.pagination?.hasNext ?? false
        );
        const moreAvailable = hasFlag && newItems.length > 0;

        setItems((prev) => (append ? [...prev, ...newItems] : newItems));

        setHasMore(moreAvailable);
        hasMoreRef.current = moreAvailable;
      } catch (error) {
        console.error('Failed to load feed:', error);
        if (!append) setItems([]);
        setHasMore(false);
        hasMoreRef.current = false;
      } finally {
        setIsLoading(false);
        setIsInitialLoad(false);
        loadingRef.current = false;

        // ✅ After React paints + layout settles, try to auto-fill if needed.
        afterPaint(() => {
          // If still no scroll, request next page
          if (!rootEl) return;
          if (loadingRef.current) return;
          if (!hasMoreRef.current) return;

          if (needsMoreToCreateScroll()) {
            const nextPage = pageRef.current + 1;

            if (nextPage > lastRequestedPageRef.current) {
              pageRef.current = nextPage;
              lastRequestedPageRef.current = nextPage;
              console.log('[Explore] afterPaint autofill page', pageRef.current);
              void loadFeed(pageRef.current, true);
            }
          }
        });
      }
    },
    [rootEl, needsMoreToCreateScroll]
  );

  // initial load
  useEffect(() => {
    pageRef.current = 1;
    lastRequestedPageRef.current = 1;
    hasMoreRef.current = true;

    setHasMore(true);
    setIsInitialLoad(true);
    setItems([]);

    void loadFeed(1);

    feed
      .getTrendingHashtags(8)
      .then((res) => setTrending(res.data || []))
      .catch(() => {});
  }, [loadFeed]);

  // observer
  useEffect(() => {
    if (!rootEl || !targetEl) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (!first?.isIntersecting) return;
        if (loadingRef.current) return;
        if (!hasMoreRef.current) return;

        const nextPage = pageRef.current + 1;

        // ✅ prevent repeats
        if (nextPage <= lastRequestedPageRef.current) return;

        pageRef.current = nextPage;
        lastRequestedPageRef.current = nextPage;

        console.log('[Explore] loading page', pageRef.current);
        void loadFeed(pageRef.current, true);

        // ✅ If still no overflow after append, keep filling (after paint)
        afterPaint(() => {
          if (!rootEl) return;
          if (loadingRef.current) return;
          if (!hasMoreRef.current) return;

          if (needsMoreToCreateScroll()) {
            const p = pageRef.current + 1;
            if (p > lastRequestedPageRef.current) {
              pageRef.current = p;
              lastRequestedPageRef.current = p;
              console.log('[Explore] observer afterPaint autofill page', pageRef.current);
              void loadFeed(pageRef.current, true);
            }
          }
        });
      },
      {
        root: rootEl,
        threshold: 0.1,
        rootMargin: '200px',
      }
    );

    observer.observe(targetEl);

    console.log('[Explore] observer attached', {
      hasRoot: !!rootEl,
      hasTarget: !!targetEl,
    });

    return () => observer.disconnect();
  }, [rootEl, targetEl, loadFeed, needsMoreToCreateScroll]);

  const refresh = () => {
    pageRef.current = 1;
    lastRequestedPageRef.current = 1;
    hasMoreRef.current = true;

    setItems([]);
    setHasMore(true);
    setIsInitialLoad(true);

    void loadFeed(1);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
            <Compass className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">Explore</h1>
            <p className="text-sm text-muted-foreground">Discover trending content</p>
          </div>
        </div>

        <button
          onClick={refresh}
          disabled={isLoading}
          className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
          aria-label="Refresh explore feed"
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
      <div ref={setRootEl} className="flex-1 min-h-0 overflow-y-auto scrollbar-hide pr-2">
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
              {items.map((item, index) => {
                if (!item?.id) return null;
                return <FeedItem key={`${item.type}-${item.id}-${index}`} item={item} />;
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

            {!isLoading && !hasMore && items.length > 0 && (
              <p className="text-sm text-muted-foreground">You've reached the end</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
