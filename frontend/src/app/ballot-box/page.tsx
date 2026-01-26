'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import {
  Box,
  RefreshCw,
  Clock,
  Users,
  CheckCircle2,
  Vote,
  Filter,
  ChevronDown,
} from 'lucide-react';
import { Card, Avatar, Button } from '@/components/ui';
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

export default function BallotBoxPage() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();
  const [items, setItems] = useState<Proposition[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [hasMore, setHasMore] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [activeTab, setActiveTab] = useState<TabType>('active');
  const [time, setTime] = useState('');
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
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
        const response = await propositions.getActive(pageNum, 10);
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
    []
  );

  // Initial load and category change
  useEffect(() => {
    pageRef.current = 1;
    hasMoreRef.current = true;
    setItems([]);
    setHasMore(true);
    setIsInitialLoad(true);
    loadPropositions(1, false, selectedCategory);
  }, [selectedCategory, loadPropositions]);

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

      {/* Header */}
      <div className="flex items-center justify-between bg-card h-14 border border-border rounded-lg mb-3 px-2 flex-shrink-0">
        <div className="flex items-center justify-between gap-16">
          <div className="text-center md:text-left">
            <span className="font-medium text-sm text-primary">Location:</span>
            <p className="font-medium text-foreground text-sm">
              {user?.location || 'Unknown location'} ({time})
            </p>
          </div>

          <div className="flex flex-row items-center justify-between gap-2">
            <div>
              <img src="/nav/vote_a.png" className="w-9 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-accent mx-0">
                Ballot Box
              </h1>
            </div>
          </div>

          <div className="text-center md:text-left hidden md:block">
            <span className="font-medium text-sm text-primary">Theme:</span>
            <p className="font-medium text-foreground text-sm">Light</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Category filter */}
          <div className="relative">
            <button
              onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-card border border-border hover:border-primary/50 transition-all"
            >
              <Filter className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm text-foreground">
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

      {/* Info banner */}
      <Card className="p-0 mb-2 flex-shrink-0 bg-gradient-to-r from-primary/10 to-accent/10 border-primary/20">
        <div className="flex items-center gap-3">
          <img src='./nav/vote_a.png' className="w-6 h-6 text-primary" />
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
                ? 'bg-primary text-white'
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
                ? 'bg-primary text-white'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <CheckCircle2 className="w-4 h-4" />
            Results
          </button>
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
                  You've seen all active propositions
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
