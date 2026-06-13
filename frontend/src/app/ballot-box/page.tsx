'use client';

/* eslint-disable @next/next/no-img-element */

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import {
  Box, RefreshCw, Clock, CheckCircle2, Filter, ChevronDown, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { useUnreadNotifications } from '@/hooks/useUnreadNotifications';
import { Card, 
  Button } from '@/components/ui';
import ThemeToggleInline from '@/components/ui/ThemeToggleInline';
import { propositions, type Proposition } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

// ✅ Reuse the shared card used everywhere else
import { PropositionCard } from '@/components/feed';
const categories = [
  'ALL',
  'POLITICS',
  'TECHNOLOGY',
  'SCIENCE',
  'HEALTH',
  'EDUCATION',
  'ENVIRONMENT',
  'ECONOMY',
  'SOCIAL',
  'ENTERTAINMENT',
  'SPORTS',
  'LIFESTYLE',
  'OTHER',
];
type TabType = 'active' | 'results';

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

// Build/ISR safety: this page is interactive and reads client auth state.
// Force runtime rendering to avoid build-time "collect page data" failures.
export const dynamic = 'force-dynamic';

export default function BallotBoxPage() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();
  const unreadCount = useUnreadNotifications();
  const [items, setItems] = useState<Proposition[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);

  const [carouselPosition, setCarouselPosition] = useState(0);
  const [carouselItems, setCarouselItems] = useState<CarouselItem[]>([]);
  const [isCarouselLoading, setIsCarouselLoading] = useState(false);
  const carouselViewportRef = useRef<HTMLDivElement | null>(null);
  const [carouselVisibleCount, setCarouselVisibleCount] = useState(3);

  const [hasMore, setHasMore] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [activeTab, setActiveTab] = useState<TabType>('active');
  const [time, setTime] = useState('');
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [hideMobileTopStack, setHideMobileTopStack] = useState(false);
  const observerTarget = useRef<HTMLDivElement | null>(null);

  // Use refs for stable observer
  const pageRef = useRef(1);
  const loadingRef = useRef(false);
  const hasMoreRef = useRef(true);

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  };

  const loadPropositions = useCallback(
    async (pageNum: number, append: boolean = false, category?: string) => {
      if (loadingRef.current) return;
      loadingRef.current = true;
      setIsLoading(true);

      try {
        const fetchFn =
          activeTab === 'results'
            ? propositions.getResults
            : propositions.getActive;
        const response = await fetchFn(pageNum, 10);
        let newItems = response.data || [];

        if (category && category !== 'ALL') {
          newItems = newItems.filter((p) => p.category === category);
        }

        if (append) {
          setItems((prev) => [...prev, ...newItems]);
        } else {
          setItems(newItems);
        }

        const hasNext =
          response.pagination?.hasNext ??
          response.pagination?.hasMore ??
          false;

        const moreAvailable = hasNext && newItems.length > 0;
        setHasMore(moreAvailable);
        hasMoreRef.current = moreAvailable;
      } catch (error) {
        console.error('Failed to load propositions:', error);
        if (!append) setItems([]);
        setHasMore(false);
        hasMoreRef.current = false;
      } finally {
        setIsLoading(false);
        setIsInitialLoad(false);
        loadingRef.current = false;
      }
    },
    [activeTab]
  );

  // Initial load and category change
  useEffect(() => {
    pageRef.current = 1;
    hasMoreRef.current = true;
    setItems([]);
    setHasMore(true);
    setIsInitialLoad(true);
    loadPropositions(1, false, selectedCategory);
  }, [selectedCategory, activeTab, loadPropositions]);

  // Time update (Pacific Time)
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

  useEffect(() => {
    const onMobileScroll = (event: Event) => {
      const customEvent = event as CustomEvent<{ hideHeader?: boolean }>;
      setHideMobileTopStack(Boolean(customEvent.detail?.hideHeader));
    };
    window.addEventListener('feed-mobile-scroll', onMobileScroll as EventListener);
    return () => window.removeEventListener('feed-mobile-scroll', onMobileScroll as EventListener);
  }, []);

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

  // Infinite scroll observer
  useEffect(() => {
    const target = observerTarget.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0].isIntersecting &&
          hasMoreRef.current &&
          !loadingRef.current
        ) {
          pageRef.current += 1;
          loadPropositions(pageRef.current, true, selectedCategory);
        }
      },
      { threshold: 0.1, rootMargin: '100px' }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [loadPropositions, selectedCategory]);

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
    pageRef.current = 1;
    hasMoreRef.current = true;
    setItems([]);
    setHasMore(true);
    loadPropositions(1, false, selectedCategory);
  };

  return (
    <div className="flex flex-col h-full min-h-0 relative">
      {/* Toast notification */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-foreground text-background rounded-lg shadow-lg text-sm animate-fade-in">
          {toast}
        </div>
      )}

      <div
        className={`overflow-hidden transition-all duration-300 ease-out ${
          hideMobileTopStack
            ? 'max-h-0 opacity-0 -translate-y-2 pointer-events-none md:max-h-[560px] md:opacity-100 md:translate-y-0 md:pointer-events-auto'
            : 'max-h-[560px] opacity-100 translate-y-0'
        }`}
      >
      {/* Header */}
      <div className="md:hidden bg-card h-14 border border-border rounded-lg mb-3 px-3 flex-shrink-0">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center h-full gap-2">
          <div className="min-w-0">
            <span className="font-medium text-xs text-[#30AD08]">Location:</span>
            <p className="font-medium text-foreground text-xs truncate">
              {user?.location || 'Unknown location'} ({time})
            </p>
          </div>
          <div className="flex items-center justify-center">
            <img src="/nav/vote_a.png" alt="" className="w-8 text-primary translate-x-full dark:hidden" />
            <img src="/nav/vote_iw.png" alt="" className="hidden w-8 text-primary translate-x-full dark:block" />
          </div>
          <div className="justify-self-end">
            <button
              onClick={handleRefresh}
              disabled={isLoading}
              className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
              title="Refresh"
            >
              <RefreshCw
                className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
        </div>
      </div>

      <div className="hidden md:flex items-center justify-between gap-3 bg-card h-14 border border-border rounded-lg mb-3 px-3 flex-shrink-0">
        <div className="flex min-w-0 flex-1 items-center justify-between gap-5">
          <div className="min-w-0 text-center md:text-left">
            <span className="font-medium text-sm text-[#30AD08]">Location:</span>
            <p className="font-medium text-foreground text-sm truncate">
              {user?.location || 'Unknown location'} ({time})
            </p>
          </div>

          <div className="flex shrink-0 flex-row items-center justify-between gap-3">
            <div className="shrink-0">
              <img src="/nav/vote_a.png" alt="" className="w-9 text-primary dark:hidden" />
              <img src="/nav/vote_iw.png" alt="" className="hidden w-9 text-primary dark:block" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-[#3C6F4D] mx-0">
                Ballot Box
              </h1>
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

        <div className="flex shrink-0 items-center gap-2">
          {/* Category filter */}
          <div className="relative">
            <button
              onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
              className="flex h-9 max-w-[12rem] items-center gap-1.5 rounded-lg bg-card border border-[#30AD08]/40 px-3 py-1.5 transition-all hover:border-[#30AD08]"
            >
              <Filter className="w-4 h-4 text-muted-foreground" />
              <span className="truncate text-sm text-foreground">
                {selectedCategory === 'ALL'
                  ? 'All Categories'
                  : selectedCategory}
              </span>
              <ChevronDown
                className={clsx(
                  'w-4 h-4 text-muted-foreground transition-transform',
                  showCategoryDropdown && 'rotate-180'
                )}
              />
            </button>

            {showCategoryDropdown && (
              <div className="absolute right-0 mt-2 w-48 bg-card border border-border rounded-xl shadow-lg z-20 py-2 max-h-64 overflow-y-auto">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => {
                      setSelectedCategory(cat);
                      setShowCategoryDropdown(false);
                    }}
                    className={clsx(
                      'w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors',
                      selectedCategory === cat
                        ? 'text-primary font-medium'
                        : 'text-foreground'
                    )}
                  >
                    {cat === 'ALL'
                      ? 'All Categories'
                      : cat.charAt(0) +
                        cat.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={handleRefresh}
            disabled={isLoading}
            className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
          >
            <RefreshCw
              className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`}
            />
          </button>
        </div>
      </div>

      {/* Carousel (desktop only) */}
      <div className="hidden md:block max-w-3xl w-full mx-auto flex-shrink-0 pb-3">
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

      {/* Info banner */}
      <Card className="p-0 mb-2 flex-shrink-0 bg-gradient-to-r from-primary/10 to-accent/10 border-primary/20">
        <div className="flex items-center gap-3">
          <img src="/nav/vote_a.png" alt="" className="w-6 h-6 text-primary dark:hidden" />
          <img src="/nav/vote_iw.png" alt="" className="hidden w-6 h-6 text-primary dark:block" />
          <div>
            <p className="font-medium text-foreground">
              Your voice matters!
            </p>
            <p className="text-sm text-muted-foreground">
              Cast your vote on community propositions. Each vote shapes our
              collective future.
            </p>
          </div>
        </div>
      </Card>

      {/* Tabs */}
        <div className="flex gap-2 p-1 bg-card/50 rounded-xl w-fit p-0">
          <button
            onClick={() => setActiveTab('active')}
            className={clsx(
              'flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-all',
              activeTab === 'active'
                ? 'bg-[#30AD08] text-white'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Clock className="w-4 h-4" />
            Active Voting
          </button>

          <button
            onClick={() => setActiveTab('results')}
            className={clsx(
              'flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-all',
              activeTab === 'results'
                ? 'bg-[#30AD08] text-white'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <CheckCircle2 className="w-4 h-4" />
            Results
          </button>
        </div>
      </div>

      {/* Propositions Feed */}
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide space-y-4 pr-2">
        {isInitialLoad ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="p-6 animate-pulse">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-full bg-muted" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-32 bg-muted rounded" />
                    <div className="h-3 w-24 bg-muted rounded" />
                  </div>
                </div>
                <div className="h-6 w-3/4 bg-muted rounded mb-4" />
                <div className="space-y-2">
                  <div className="h-12 w-full bg-muted rounded-xl" />
                  <div className="h-12 w-full bg-muted rounded-xl" />
                  <div className="h-12 w-full bg-muted rounded-xl" />
                </div>
              </Card>
            ))}
          </div>
        ) : items.length === 0 ? (
          <Card className="p-8 text-center">
            <Box className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground mb-2">
              No active propositions
            </p>
            <p className="text-sm text-muted-foreground">
              {selectedCategory !== 'ALL'
                ? 'Try selecting a different category or check back later.'
                : 'Check back later for new propositions to vote on.'}
            </p>
            <Link href="/primers">
              <Button variant="secondary" className="mt-4">
                Browse Primers
              </Button>
            </Link>
          </Card>
        ) : (
          <>
            {items.map((proposition) => (
              <PropositionCard
                key={proposition.id}
                proposition={proposition}
                onUpdate={(updated) => {
                  setItems((prev) =>
                    prev.map((p) =>
                      p.id === updated.id ? updated : p
                    )
                  );
                }}
              />
            ))}

            {/* Infinite scroll trigger */}
            <div
              ref={observerTarget}
              className="h-20 flex items-center justify-center"
            >
              {isLoading && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  <span className="text-sm">Loading more...</span>
                </div>
              )}
              {!hasMore && items.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  You&apos;ve seen all active propositions
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
