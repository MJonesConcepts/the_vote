'use client';

import { ChevronLeft, ChevronRight, Compass, PlusCircle, RefreshCw } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui';
import ThemeToggleInline from '@/components/ui/ThemeToggleInline';
import { FeedItem } from '@/components/feed';
import { feed, posts, propositions, type FeedItem as FeedItemType } from '@/lib/api';
import { useUnreadNotifications } from '@/hooks/useUnreadNotifications';

// Featured propositions for carousel
const featuredPropositions = [
  {
    id: 'Prop: #AP-00101D',
    title: 'Which is the best Hair Do?',
    votes: 1200,
    image: '/thumbnails/thumb_1.png',
  },
  {
    id: 'Prop: #AP-00017D',
    title: 'Should Trump be Arrested?',
    votes: 890,
    image: '/thumbnails/thumb_2.png',
  },
  {
    id: 'Prop: #AP-00026D',
    title: 'What is the all time best Vacation spot?',
    votes: 756,
    image: '/thumbnails/thumb_3.png',
  },
  {
    id: 'Prop: #AP-00109D',
    title: 'Remote vs Office. Which is more efficient',
    votes: 542,
    image: '/thumbnails/thumb_4.png',
  },
  {
    id: 'Prop: #AP-00010D',
    title: 'Will AI be a benefit to humanity despite bad users',
    votes: 923,
    image: '/thumbnails/thumb_5.png',
  },
  {
    id: 'Prop: #AP-00074D',
    title: 'Is climate change a real concern?',
    votes: 1105,
    image: '/thumbnails/thumb_6.png',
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

const handleItemUpdate = (updated: any) => {
  const updatedId = getId(updated);
  if (!updatedId) return;

  setItems((prev) =>
    prev.map((it) => {
      const payload: any = (it as any).data ?? it;
      const itemId = String(payload?.id ?? (it as any).id ?? payload?._id ?? '');
      if (itemId !== updatedId) return it;

      return {
        ...it,
        id: updatedId,
        data: { ...(payload ?? {}), ...updated, id: updatedId },
      } as FeedItemType;
    })
  );
};

const handlePostRemove = (postId: string) => {
  const id = String(postId);
  setItems((prev) => prev.filter((it) => !(it.type === "post" && String(it.id) === id)));
};

const handleItemRemove = (itemId: string) => {
  const id = String(itemId);
  setItems((prev) =>
    prev.filter((it) => {
      const payload: any = (it as any).data ?? it;
      const currentId = String(payload?.id ?? (it as any).id ?? payload?._id ?? '');
      return currentId !== id;
    })
  );
};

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

const CAROUSEL_CARD_WIDTH = 245;
const CAROUSEL_GAP = 16;

 const { isAuthenticated, user } = useAuthStore();
  const unreadCount = useUnreadNotifications();
  const [postDraft, setPostDraft] = useState('');
  const [isPosting, setIsPosting] = useState(false);
  const [postError, setPostError] = useState('');

  const handleCreatePost = async () => {
    if (!postDraft.trim() || isPosting) return;
    setIsPosting(true);
    setPostError('');
    try {
      const res = await posts.create({ content: postDraft.trim(), visibility: 'PUBLIC' });
      setItems((prev) => [{ type: 'post', id: String(res.data?.id ?? ''), data: res.data } as FeedItemType, ...prev]);
      setPostDraft('');
    } catch {
      setPostError('Failed to post. Please try again.');
    } finally {
      setIsPosting(false);
    }
  };
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
 const [targetEl, setTargetEl] = useState<HTMLDivElement | null>(null);
  const [time, setTime] = useState('');
  const [items, setItems] = useState<FeedItemType[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [carouselPosition, setCarouselPosition] = useState(0);
  const [carouselItems, setCarouselItems] = useState<CarouselItem[]>([]);
  const [isCarouselLoading, setIsCarouselLoading] = useState(false);
  const carouselViewportRef = useRef<HTMLDivElement | null>(null);
  const [carouselVisibleCount, setCarouselVisibleCount] = useState(3);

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

  useEffect(() => {
    const viewport = carouselViewportRef.current;
    if (!viewport) return;

    const updateVisibleCount = () => {
      const next = Math.max(
        1,
        Math.floor((viewport.clientWidth + CAROUSEL_GAP) / (CAROUSEL_CARD_WIDTH + CAROUSEL_GAP))
      );
      setCarouselVisibleCount(next);
    };

    updateVisibleCount();
    const observer = new ResizeObserver(updateVisibleCount);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  const maxCarouselPosition = Math.max(0, carouselItems.length - carouselVisibleCount);

  useEffect(() => {
    setCarouselPosition((position) => Math.min(position, maxCarouselPosition));
  }, [maxCarouselPosition]);

   // Carousel controls
  const handleCarouselNext = () => {
    if (carouselPosition < maxCarouselPosition) {
      setCarouselPosition((prev) => prev + 1);
    }
  };

  const handleCarouselPrev = () => {
    if (carouselPosition > 0) {
      setCarouselPosition((prev) => prev - 1);
    }
  };

  const handleRefresh = () => {
    cursorRef.current = undefined;
    setItems([]);
    setIsInitialLoad(true);
    void loadMore(true);
  };

  

  return (
    <div ref={setRootEl} className="h-full min-h-0 overflow-y-auto scrollbar-hide pr-2 space-y-3">
      <div>
      {/* Header - Mobile */}
      <div className="md:hidden bg-card h-14 border border-border rounded-lg mb-3 px-3 flex-shrink-0">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center h-full gap-2">
          <div className="min-w-0">
            <span className="font-medium text-xs text-[#30AD08]">Location:</span>
            <p className="font-medium text-foreground text-xs truncate">
              {user?.location || 'Unknown location'} ({time})
            </p>
          </div>
          <div className="flex items-center justify-center">
            <img src="/nav/trend_a.png" alt="" className="w-8 text-primary translate-x-full" />
          </div>
          <div className="justify-self-end">
            <button onClick={handleRefresh} disabled={isLoading} className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all" title="Refresh">
              <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Header - Desktop */}
      <div className="hidden md:flex items-center justify-between gap-5 bg-card h-14 border border-border rounded-lg mb-3 px-3 flex-shrink-0">
        <div className="flex min-w-0 flex-1 items-center justify-between gap-5">
          <div className="min-w-0 text-center md:text-left">
            <span className="font-medium text-sm text-[#30AD08]">Location:</span>
            <p className="font-medium text-foreground text-sm truncate">
              {user?.location || 'Unknown location'} ({time})
            </p>
          </div>
          <div className="flex shrink-0 flex-row items-center justify-between gap-3">
            <div>
              <img src='/nav/trend_a.png' alt="" className="w-9 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-[#3C6F4D]">Explore</h1>
            </div>
          </div>
          
          <Link href="/notifications" className="relative hidden md:flex shrink-0 p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all">
            <img src="/nav/notifications_i.png" alt="Notifications" className="w-5 h-5 dark:hidden" />
            <img src="/nav/notifications_iw.png" alt="Notifications" className="w-5 h-5 hidden dark:block" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] leading-4 font-semibold text-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Link>
          <ThemeToggleInline className="shrink-0 text-center md:text-left hidden md:block" />
        </div>
        <button onClick={handleRefresh} disabled={isLoading} className="shrink-0 p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all">
          <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

       {/* Carousel */}
      <div className="max-w-3xl w-full mx-auto flex-shrink-0 pb-3">
        <div className="relative">
          <div ref={carouselViewportRef} className="overflow-hidden rounded-lg relative">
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
              disabled={carouselPosition === 0 || maxCarouselPosition === 0}
              className="absolute left-1 top-1/2 -translate-y-1/2 z-10 p-2 rounded-lg bg-black/40 hover:bg-black/60 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
            >
              <ChevronLeft className="w-5 h-5 text-white" />
            </button>
            <button
              onClick={handleCarouselNext}
              disabled={carouselPosition >= maxCarouselPosition}
              className="absolute right-1 top-1/2 -translate-y-1/2 z-10 p-2 rounded-lg bg-black/40 hover:bg-black/60 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
            >
              <ChevronRight className="w-5 h-5 text-white" />
            </button>
          </div>
        </div>
      </div>
      </div>

      {/* Post Composer */}
      <div className="flex items-start gap-2 mb-3 flex-shrink-0">
        <div
          className="w-11 h-11 border border-border rounded-full overflow-hidden flex-shrink-0 flex items-center justify-center text-white font-bold text-xl"
          style={{ background: 'linear-gradient(135deg, #DBFFE7 0%, #309113 100%)' }}
        >
          {user?.displayName?.charAt(0) || 'G'}
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <form className="flex h-11" onSubmit={(e) => { e.preventDefault(); handleCreatePost(); }}>
            <textarea
              placeholder="Exercise Your Voice..."
              value={postDraft}
              onChange={(e) => setPostDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleCreatePost(); } }}
              className="h-11 w-full border border-border rounded-l-lg bg-card placeholder-muted-foreground text-foreground text-sm px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
            />
            <button type="submit" disabled={!postDraft.trim() || isPosting}
              className="h-11 flex items-center justify-center w-20 border border-l-0 border-border rounded-r-lg bg-[#92DA92] text-[#12351E] text-sm font-medium disabled:opacity-60 disabled:cursor-not-allowed hover:bg-[#82C982] transition-colors">
              {isPosting ? 'Posting...' : 'Post'}
            </button>
          </form>
          {postError && <div className="text-xs text-destructive">{postError}</div>}
        </div>
        <Link href={isAuthenticated ? '/create' : '/auth/login'} className="flex-shrink-0">
          <button className={['h-11 px-3 flex items-center gap-1.5 rounded-xl font-medium text-sm transition-all', isAuthenticated ? 'bg-[#2DCF2E] hover:bg-[#26BA28] text-white' : 'bg-muted hover:bg-muted/80 text-muted-foreground'].join(' ')}>
            <PlusCircle className="w-4 h-4" /><span className="hidden sm:inline">Create</span>
          </button>
        </Link>
      </div>

      {/* Feed with Infinite Scroll */}
      <div>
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
                const resolvedId = String(
                  (item as any)?.id ??
                    (item as any)?.data?.id ??
                    (item as any)?._id ??
                    `${(item as any)?.type ?? 'feed'}-${index}`
                );
                const normalizedItem = {
                  ...(item as any),
                  id: resolvedId,
                  data: { ...((item as any)?.data ?? {}), id: resolvedId },
                } as FeedItemType;

                return (
                  <FeedItem
                    key={`${item.type}-${resolvedId}`}
                    item={normalizedItem}
                    onPostUpdate={handlePostUpdate}
                    onItemUpdate={handleItemUpdate}
                    onPostRemove={() => handlePostRemove(resolvedId)}
                    onItemRemove={() => handleItemRemove(resolvedId)}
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
