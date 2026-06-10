'use client';

/* eslint-disable @next/next/no-img-element */

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, PlusCircle, RefreshCw } from 'lucide-react';
import { useUnreadNotifications } from '@/hooks/useUnreadNotifications';
import { Card } from '@/components/ui';
import ThemeToggleInline from '@/components/ui/ThemeToggleInline';
import { FeedItem } from '@/components/feed';
import GuestAuthTabsCard from '@/components/auth/GuestAuthTabsCard';
import { useAuthStore } from '@/store/auth';
import { feed, posts, propositions, type FeedItem as FeedItemType } from '@/lib/api';
import { detectMedia, type PastedMedia } from '@/lib/mediaPaste';
import MediaPastePreview from '@/components/media/MediaPastePreview';

const carouselThumbs = [
  '/thumbnails/thumb_1.png',
  '/thumbnails/thumb_2.png',
  '/thumbnails/thumb_3.png',
  '/thumbnails/thumb_4.png',
  '/thumbnails/thumb_5.png',
  '/thumbnails/thumb_6.png',
  '/thumbnails/thumb_7.png',
  '/thumbnails/thumb_8.png',
  '/thumbnails/thumb_9.png',
];

type CarouselItem = {
  id: string;
  code: string;
  title: string;
  votes: number;
  image: string;
};

export default function FeedPage() {
  const { isAuthenticated, user } = useAuthStore();
  const router = useRouter();
  const unreadCount = useUnreadNotifications();
  const [feedItems, setFeedItems] = useState<FeedItemType[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [carouselPosition, setCarouselPosition] = useState(0);
  const [carouselItems, setCarouselItems] = useState<CarouselItem[]>([]);
  const [isCarouselLoading, setIsCarouselLoading] = useState(false);
  const [time, setTime] = useState('');
  const [postDraft, setPostDraft] = useState('');
  const [postError, setPostError] = useState('');
  const [isPosting, setIsPosting] = useState(false);
  const [pastedMedia, setPastedMedia] = useState<PastedMedia | null>(null);
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const [targetEl, setTargetEl] = useState<HTMLDivElement | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [hideMobileTopStack, setHideMobileTopStack] = useState(false);
  

  const handleCreatePost = async () => {
    const text = postDraft.trim();
    if (!text && !pastedMedia) return;

    if (!isAuthenticatedRef.current) {
      router.push('/auth/login');
      return;
    }

    setIsPosting(true);
    setPostError('');

    try {
      const result = await posts.create({
        content: text,
        visibility: 'PUBLIC',
        ...(pastedMedia ? { mediaUrls: [pastedMedia.url], mediaTypes: [pastedMedia.type === 'image' ? 'image/url' : pastedMedia.type === 'video' ? 'video/url' : 'embed/url'] } : {}),
      });
      const created = result.data;
      const author = created.author ?? user;
      const createdAt = created.createdAt ?? new Date().toISOString();

      const normalized = { ...created, author };
      const newItem: FeedItemType = {
        type: 'post',
        id: String(created.id ?? ''),
        author: author ?? { id: 'anonymous', username: 'anonymous', displayName: 'Anonymous' },
        createdAt,
        content: normalized.content,
        mediaUrls: normalized.mediaUrls,
        mediaTypes: normalized.mediaTypes,
        yayCount: normalized.yayCount ?? 0,
        nayCount: normalized.nayCount ?? 0,
        commentCount: normalized.commentCount ?? 0,
        shareCount: normalized.shareCount ?? 0,
        hasYayed: normalized.hasYayed,
        hasNayed: normalized.hasNayed,
        hasBookmarked: normalized.hasBookmarked,
        data: normalized,
      };

      setFeedItems((prev) => [newItem, ...prev]);
      setPostDraft('');
      setPastedMedia(null);
    } catch (error: any) {
      setPostError(error?.message || 'Failed to create post');
    } finally {
      setIsPosting(false);
    }
  };


  // Use refs for values that should not trigger re-renders
  const pageRef = useRef(1);
  const cursorRef = useRef<string | undefined>(undefined);
  const loadingRef = useRef(false);
  const hasMoreRef = useRef(true);
  const isAuthenticatedRef = useRef(isAuthenticated);
  const lastScrollTopRef = useRef(0);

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

  // Load carousel propositions (random thumbnails per load)
  useEffect(() => {
    const loadCarousel = async () => {
      try {
        setIsCarouselLoading(true);
        const res = await propositions.getActive(1, 12);
        const items = Array.isArray(res.data) ? res.data : [];
        const mapped = items.map((p) => {
          const code = String(p.propositionCode || p.id || '').replace(/^#/, '');
          const image =
            carouselThumbs[Math.floor(Math.random() * carouselThumbs.length)];
          return {
            id: String(p.id || ''),
            code,
            title: String(p.title || 'Untitled proposition'),
            votes: Number(
              (p as any)?.totalVotes ??
                (p as any)?._count?.votes ??
                (p as any)?.votesCount ??
                0
            ),
            image,
          } as CarouselItem;
        });
        setCarouselItems(mapped);
        setCarouselPosition(0);
      } catch (error) {
        console.error('Failed to load carousel propositions:', error);
        setCarouselItems([]);
      } finally {
        setIsCarouselLoading(false);
      }
    };

    loadCarousel();
  }, []);

  // Load feed from API
  const loadFeed = useCallback(async (pageNum: number, append: boolean = false) => {
    // Prevent duplicate requests
    if (loadingRef.current) return;
    loadingRef.current = true;
    setIsLoading(true);

    try {
      if (isAuthenticatedRef.current) {
        const response = await feed.getHome(pageNum, 20);
        let newItems = response.data || [];
        let usedExploreFallback = false;

        // If home feed is empty, fall back to explore so authenticated users still see content.
        if (pageNum === 1 && newItems.length === 0) {
          const exploreRes = await feed.getExploreInfinite(undefined, 10);
          newItems = (exploreRes.data?.data ?? []) as FeedItemType[];
          usedExploreFallback = true;
        }

        if (append) {
          setFeedItems((prev) => [...prev, ...newItems]);
        } else {
          setFeedItems(newItems);
        }

        const hasNext = response.pagination?.hasNext ?? response.pagination?.hasMore ?? false;
        const moreAvailable = usedExploreFallback ? true : hasNext && newItems.length > 0;
        setHasMore(moreAvailable);
        hasMoreRef.current = moreAvailable;
      } else {
        const fetchPage = async (cursor: string | undefined) => {
          const res = await feed.getExploreInfinite(cursor, 10);
          const payload = res.data;
          return {
            payload,
            items: (payload?.data ?? []) as FeedItemType[],
            nextCursor: payload?.cursor as string | undefined,
          };
        };

        let { payload, items: newItems, nextCursor } = await fetchPage(cursorRef.current);

        if (newItems.length === 0 && !nextCursor) {
          cursorRef.current = undefined;
          ({ payload, items: newItems, nextCursor } = await fetchPage(undefined));
        }

        cursorRef.current = nextCursor;

        if (append) {
          setFeedItems((prev) => [...prev, ...newItems]);
        } else {
          setFeedItems(newItems);
        }

        // Explore-style continuous feed for guests.
        setHasMore(true);
        hasMoreRef.current = true;
      }
    } catch (error) {
      console.error('Failed to load feed:', error);
      if (!append) {
        setFeedItems([]);
      }
      setHasMore(false);
      hasMoreRef.current = false;
    } finally {
      setIsLoading(false);
      setIsInitialLoad(false);
      loadingRef.current = false;
    }
  }, []);

  // Initial load
  useEffect(() => {
    if (!isAuthenticated) {
      pageRef.current = 1;
      cursorRef.current = undefined;
      hasMoreRef.current = false;
      setFeedItems([]);
      setHasMore(false);
      setIsInitialLoad(false);
      return;
    }

    pageRef.current = 1;
    cursorRef.current = undefined;
    hasMoreRef.current = true;
    setFeedItems([]);
    setHasMore(true);
    setIsInitialLoad(true);
    loadFeed(1, false);
  }, [isAuthenticated, loadFeed]);

  // Infinite scroll observer - stable callback that uses refs
  useEffect(() => {
    if (!targetEl) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting || loadingRef.current) return;
        const canLoad = isAuthenticatedRef.current ? hasMoreRef.current : true;
        if (canLoad) {
          if (isAuthenticatedRef.current) {
            pageRef.current += 1;
            loadFeed(pageRef.current, true);
          } else {
            loadFeed(1, true);
          }
        }
      },
      { 
        threshold: 0.1,
        root: rootEl,
        rootMargin: '200px'
      }
    );

    observer.observe(targetEl);
    return () => observer.disconnect();
  }, [loadFeed, rootEl, targetEl]);

  useEffect(() => {
    const updateViewport = () => setIsMobileViewport(window.innerWidth < 1024);
    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    const onMobileScroll = (event: Event) => {
      const customEvent = event as CustomEvent<{ hideHeader?: boolean }>;
      setHideMobileTopStack(Boolean(customEvent.detail?.hideHeader));
    };
    window.addEventListener('feed-mobile-scroll', onMobileScroll as EventListener);
    return () => window.removeEventListener('feed-mobile-scroll', onMobileScroll as EventListener);
  }, []);

  useEffect(() => {
    if (!rootEl || !isMobileViewport) {
      setHideMobileTopStack(false);
      window.dispatchEvent(
        new CustomEvent('feed-mobile-scroll', { detail: { hideHeader: false } })
      );
      return;
    }

    const handleScroll = () => {
      const currentTop = rootEl.scrollTop;
      const previousTop = lastScrollTopRef.current;
      const delta = currentTop - previousTop;

      if (Math.abs(delta) < 6) return;

      if (currentTop > 8 && delta > 0) {
        setHideMobileTopStack(true);
        window.dispatchEvent(
          new CustomEvent('feed-mobile-scroll', {
            detail: { hideHeader: true },
          })
        );
      }

      lastScrollTopRef.current = currentTop;
    };

    lastScrollTopRef.current = rootEl.scrollTop;
    rootEl.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      rootEl.removeEventListener('scroll', handleScroll);
      window.dispatchEvent(
        new CustomEvent('feed-mobile-scroll', { detail: { hideHeader: false } })
      );
    };
  }, [rootEl, isMobileViewport]);

  // Carousel controls
  const handleCarouselNext = () => {
    if (carouselPosition < Math.max(0, carouselItems.length - 3)) {
      setCarouselPosition((prev) => prev + 1);
    }
  };

  const handleCarouselPrev = () => {
    if (carouselPosition > 0) {
      setCarouselPosition((prev) => prev - 1);
    }
  };

  const handleRefresh = () => {
    pageRef.current = 1;
    cursorRef.current = undefined;
    hasMoreRef.current = true;
    setFeedItems([]);
    setHasMore(true);
    loadFeed(1, false);
  };

  const handleFeedItemUpdate = (updated: any) => {
    const updatedId = String(updated?.id ?? updated?._id ?? '');
    if (!updatedId) return;

    setFeedItems((prev) =>
      prev.map((item) => {
        const data = getItemData(item);
        const itemId = String(data?.id ?? (item as any).id ?? data?._id ?? '');
        if (itemId !== updatedId) return item;

        return {
          ...(item as any),
          id: updatedId,
          data: { ...(data ?? {}), ...updated, id: updatedId },
        } as FeedItemType;
      })
    );
  };

  const handleFeedItemRemove = (id: string) => {
    setFeedItems((prev) =>
      prev.filter((item) => {
        const data = getItemData(item);
        const itemId = String(data?.id ?? (item as any).id ?? data?._id ?? '');
        return itemId !== id;
      })
    );
  };

  // Helper to get data from feed item
  const getItemData = (item: FeedItemType) => {
    if ('data' in item && item.data) {
      return item.data;
    }
    return item as any;
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div
        className={`overflow-hidden transition-all duration-300 ease-out ${
          isMobileViewport
            ? hideMobileTopStack
              ? 'max-h-0 opacity-0 -translate-y-2 pointer-events-none'
              : 'max-h-[680px] opacity-100 translate-y-0'
            : 'max-h-[680px] opacity-100 translate-y-0'
        }`}
      >
        {/* Header Strip - Mobile */}
        <div className="max-w-3xl w-full mx-auto md:hidden bg-card h-14 border border-border rounded-lg mb-3 px-3 flex-shrink-0">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center h-full gap-2">
            <div className="min-w-0">
              <span className="font-medium text-xs text-primary">Location:</span>
              <p className="font-medium text-foreground text-xs truncate">
                {user?.location || 'Unknown location'} ({time})
              </p>
            </div>
            <div className="flex items-center justify-center">
              <img src="/nav/home_a.png" alt="" className="w-8 translate-x-full" />
            </div>
            <div className="justify-self-end">
              <button onClick={handleRefresh} disabled={isLoading} className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all" title="Refresh">
                <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Header Strip - Desktop */}
        <div className="max-w-3xl w-full mx-auto hidden md:flex items-center justify-between bg-card h-14 border border-border rounded-lg mb-3 px-4 flex-shrink-0">
          <div className="flex items-center justify-between gap-25">
            <div className="text-center md:text-left">
              <span className="font-medium text-sm text-primary">Location:</span>
              <p className="font-medium text-foreground text-sm">
                {user?.location || 'Unknown location'} ({time})
              </p>
            </div>
            <div className="text-center md:text-left hidden sm:block">
              <span className="font-medium text-sm text-primary">Concept of the Day:</span>
              <p className="font-medium text-foreground text-sm">Evolution</p>
            </div>
            <Link href="/notifications" className="relative hidden md:flex p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all">
              <img src="/nav/notifications_i.png" alt="Notifications" className="w-5 h-5 dark:hidden" />
              <img src="/nav/notifications_iw.png" alt="Notifications" className="w-5 h-5 hidden dark:block" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] leading-4 font-semibold text-center">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>
            <ThemeToggleInline className="text-center md:text-left hidden md:block" />
          </div>
          <button onClick={handleRefresh} disabled={isLoading} className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all">
            <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Carousel — hidden on mobile when not authenticated (prevents scroll jitter) */}
        {(!isMobileViewport || isAuthenticated) && <div className="max-w-3xl w-full mx-auto flex-shrink-0 pb-3">
          <div className="relative">
            <div className="overflow-hidden rounded-lg relative">
              {isCarouselLoading && carouselItems.length === 0 ? (
                <div className="h-[150px] flex items-center justify-center text-muted-foreground text-sm">
                  Loading propositions...
                </div>
              ) : null}
              <div
                className="flex gap-4 transition-transform duration-300 ease-out"
                style={{
                  transform: `translateX(calc(-${carouselPosition} * (245px + 16px)))`,
                }}
              >
                {carouselItems.map((proposition) => (
                  <Link
                    key={proposition.id}
                    href={`/propositions/${encodeURIComponent(proposition.id)}`}
                    className="flex-shrink-0 rounded-lg overflow-hidden cursor-pointer hover:shadow-lg transition-shadow group relative block"
                    style={{ width: '245px', height: '150px' }}
                  >
                    <img
                      src={proposition.image}
                      alt={proposition.title}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1494172961521-33799ddd43a5?w=400&h=300&fit=crop';
                      }}
                    />
                    <div className="absolute inset-0 bg-black/10 group-hover:bg-black/50 transition-colors" />
                    <div className="absolute inset-0 flex flex-col justify-between p-3">
                      <div className="space-y-1">
                        <h3 className="font-bold text-xl text-[#F2AF0D] drop-shadow-lg">
                          {`Prop: ${proposition.code}`}
                        </h3>
                        <h4 className="font-bold text-sm line-clamp-2 text-white drop-shadow-lg">
                          {proposition.title}
                        </h4>
                      </div>
                      <p className="text-sm font-semibold text-accent drop-shadow-lg">
                        {proposition.votes.toLocaleString()} votes
                      </p>
                    </div>
                  </Link>
                ))}
              </div>

              {/* Carousel Navigation */}
              <button
                onClick={handleCarouselPrev}
                disabled={carouselPosition === 0 || carouselItems.length <= 3}
                className="absolute left-1 top-1/2 -translate-y-1/2 z-10 p-2 rounded-lg bg-black/40 hover:bg-black/60 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              >
                <ChevronLeft className="w-5 h-5 text-white" />
              </button>
              <button
                onClick={handleCarouselNext}
                disabled={carouselPosition >= Math.max(0, carouselItems.length - 3)}
                className="absolute right-1 top-1/2 -translate-y-1/2 z-10 p-2 rounded-lg bg-black/40 hover:bg-black/60 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              >
                <ChevronRight className="w-5 h-5 text-white" />
              </button>
            </div>
          </div>
        </div>}

        {/* Exercise Your Voice Input — hidden on mobile when not authenticated */}
        {(!isMobileViewport || isAuthenticated) && <div className="max-w-3xl w-full mx-auto flex items-start gap-2 mb-3 flex-shrink-0">
          <div
            className="w-11 h-11 border border-border rounded-full overflow-hidden flex-shrink-0 flex items-center justify-center text-white font-bold text-xl"
            style={{ background: 'linear-gradient(135deg, #DBFFE7 0%, #309113 100%)' }}
          >
            {user?.displayName?.charAt(0) || 'G'}
          </div>
          <div className="flex flex-1 flex-col gap-2">
            <form
              className="flex h-11"
              onSubmit={(e) => {
                e.preventDefault();
                handleCreatePost();
              }}
            >
              <textarea
                placeholder="Exercise Your Voice..."
                value={postDraft}
                onChange={(e) => setPostDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleCreatePost();
                  }
                }}
                onPaste={(e) => {
                  const text = e.clipboardData.getData('text/plain').trim();
                  const media = detectMedia(text);
                  if (media) {
                    e.preventDefault();
                    setPastedMedia(media);
                  }
                }}
                className="h-11 w-full border border-border rounded-l-lg bg-card placeholder-muted-foreground text-foreground text-sm px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
              />
              <button
                type="submit"
                disabled={(!postDraft.trim() && !pastedMedia) || isPosting}
                className="h-11 flex items-center justify-center w-20 border border-l-0 border-border rounded-r-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60 disabled:cursor-not-allowed hover:bg-primary/90 transition-colors"
              >
                {isPosting ? 'Posting...' : 'Post'}
              </button>
            </form>

            {pastedMedia && (
              <MediaPastePreview media={pastedMedia} onRemove={() => setPastedMedia(null)} />
            )}
            {postError && (
              <div className="text-xs text-destructive">{postError}</div>
            )}
          </div>
          {/* Create button — same height as avatar */}
          <Link
            href={isAuthenticated ? '/create' : '/auth/login'}
            className="flex-shrink-0"
          >
            <button
              className={[
                'h-11 px-3 flex items-center gap-1.5 rounded-xl font-medium text-sm transition-all',
                isAuthenticated
                  ? 'bg-primary hover:bg-primary/90 text-primary-foreground hover:shadow-glow'
                  : 'bg-muted hover:bg-muted/80 text-muted-foreground',
              ].join(' ')}
              title={isAuthenticated ? 'Create' : 'Login to create'}
            >
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">Create</span>
            </button>
          </Link>
        </div>}
      </div>

      {/* Feed with Infinite Scroll - This is the scrollable area */}
      <div ref={setRootEl} className="flex-1 min-h-0 overflow-y-auto scrollbar-hide space-y-3">
        {!isAuthenticated ? (
          <div className="max-w-3xl w-full mx-auto">
            <GuestAuthTabsCard />
          </div>
        ) : isInitialLoad ? (
          // Loading skeletons
          <div className="max-w-3xl w-full mx-auto space-y-4">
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
        ) : feedItems.length === 0 ? (
          // Empty state
          <Card className="max-w-3xl w-full mx-auto p-8 text-center">
            <p className="text-muted-foreground mb-4">No posts yet. Be the first to share!</p>
            <Link
              href="/create"
              className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-6 py-2 rounded-xl hover:bg-primary/90 transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              Create Post
            </Link>
          </Card>
        ) : (
          // Feed items
          <div className="max-w-3xl w-full mx-auto space-y-3">
            {feedItems.map((item, index) => {
            const data = getItemData(item);
            if (!data) return null;

            const resolvedId = String(
              data.id ?? (item as any).id ?? data._id ?? `${item.type}-${index}`
            );
            const normalizedItem = {
              ...(item as any),
              id: resolvedId,
              data: { ...data, id: resolvedId },
            } as FeedItemType;

            return (
              <FeedItem
                key={`${item.type}-${resolvedId}`}
                item={normalizedItem}
                onItemUpdate={handleFeedItemUpdate}
                onItemRemove={() => handleFeedItemRemove(resolvedId)}
              />
            );
            })}
          </div>
        )}

        {/* Infinite scroll trigger (always rendered) */}
        {isAuthenticated && (
          <div
            ref={setTargetEl}
            className="h-20 flex items-center justify-center"
          >
            {isLoading && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                <span className="text-sm">Loading more...</span>
              </div>
            )}
            {!hasMore && feedItems.length > 0 && (
              <p className="text-sm text-muted-foreground">You&apos;ve reached the end</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
