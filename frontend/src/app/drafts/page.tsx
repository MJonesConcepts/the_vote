'use client';

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { clsx } from 'clsx';
import { Lightbulb, Plus, Filter, RefreshCw } from 'lucide-react';
import { useUnreadNotifications } from '@/hooks/useUnreadNotifications';

import { DraftCard, PrimerCard } from '@/components/feed';
import { Card, Button } from '@/components/ui';
import ThemeToggleInline from '@/components/ui/ThemeToggleInline';
import { drafts, primers, type Draft, type Primer } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

type DraftsItem = { kind: 'draft' | 'primer'; data: Draft | Primer };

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
];

export default function DraftsPage() {
  const { isAuthenticated, user } = useAuthStore();
  const unreadCount = useUnreadNotifications();
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [items, setItems] = useState<DraftsItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [time, setTime] = useState('');
  const [hideMobileTopStack, setHideMobileTopStack] = useState(false);

  const loadDrafts = useCallback(async (pageNum: number = 1, append: boolean = false) => {
    try {
      setIsLoading(true);
      const category = selectedCategory === 'ALL' ? undefined : selectedCategory;
      const [draftRes, primerRes] = await Promise.all([
        drafts.getFeed(pageNum, 20, category),
        primers.getFeed(pageNum, 20, category),
      ]);

      const merged: DraftsItem[] = [
        ...(draftRes.data ?? []).map((d) => ({ kind: 'draft' as const, data: d })),
        ...(primerRes.data ?? []).map((p) => ({ kind: 'primer' as const, data: p })),
      ].sort((a, b) => {
        const aTime = new Date(a.data.createdAt).getTime();
        const bTime = new Date(b.data.createdAt).getTime();
        return bTime - aTime;
      });

      if (append) {
        setItems((prev) => [...prev, ...merged]);
      } else {
        setItems(merged);
      }
      const draftsMore = draftRes.pagination.hasNext ?? draftRes.pagination.hasMore ?? false;
      const primersMore = primerRes.pagination.hasNext ?? primerRes.pagination.hasMore ?? false;
      setHasMore(draftsMore || primersMore);
    } catch (error) {
      console.error('Failed to load drafts:', error);
    } finally {
      setIsLoading(false);
    }
  }, [selectedCategory]);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const tz = user?.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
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
    setPage(1);
    loadDrafts(1);
  }, [selectedCategory, loadDrafts]);

  useEffect(() => {
    const onMobileScroll = (event: Event) => {
      const customEvent = event as CustomEvent<{ hideHeader?: boolean }>;
      setHideMobileTopStack(Boolean(customEvent.detail?.hideHeader));
    };
    window.addEventListener('feed-mobile-scroll', onMobileScroll as EventListener);
    return () => window.removeEventListener('feed-mobile-scroll', onMobileScroll as EventListener);
  }, []);

  const loadMore = () => {
    const nextPage = page + 1;
    setPage(nextPage);
    loadDrafts(nextPage, true);
  };

  const handleRefresh = () => {
    setPage(1);
    loadDrafts(1, false);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div
        className={`overflow-hidden transition-all duration-300 ease-out ${
          hideMobileTopStack
            ? 'max-h-0 opacity-0 -translate-y-2 pointer-events-none md:max-h-[240px] md:opacity-100 md:translate-y-0 md:pointer-events-auto'
            : 'max-h-[240px] opacity-100 translate-y-0'
        }`}
      >
      <div className="md:hidden bg-card h-14 border border-border rounded-lg mb-3 px-3 flex-shrink-0">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center h-full gap-2">
          <div className="min-w-0">
            <span className="font-medium text-xs text-[#30AD08]">Location:</span>
            <p className="font-medium text-foreground text-xs truncate">
              {user?.location || 'Unknown location'} ({time})
            </p>
          </div>
          <div className="flex items-center justify-center">
            <img src="/nav/primers_a.png" alt="" className="w-8 text-primary translate-x-full dark:hidden" />
            <img src="/nav/primers_a_drk.png" alt="" className="hidden w-8 text-primary translate-x-full dark:block" />
          </div>
          <div className="justify-self-end">
            <button
              onClick={handleRefresh}
              disabled={isLoading}
              className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
              title="Refresh"
            >
              <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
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
              <img src="/nav/primers_a.png" alt="" className="w-9 text-primary dark:hidden" />
              <img src="/nav/primers_a_drk.png" alt="" className="hidden w-9 text-primary dark:block" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-[#3C6F4D]">Drafts</h1>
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

        {isAuthenticated && (
          <Link
            href="/create?type=draft"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#30AD08] px-3 text-sm font-medium text-white transition-colors hover:bg-[#278F07]"
          >
              <Plus className="w-4 h-4" />
              New Draft
          </Link>
        )}
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        <Filter className="w-4 h-4 text-muted-foreground flex-shrink-0" />
        {categories.map((category) => (
          <button
            key={category}
            onClick={() => setSelectedCategory(category)}
            className={clsx(
              'px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all',
              selectedCategory === category
                ? 'bg-yay/20 text-yay'
                : 'bg-muted text-muted-foreground hover:text-foreground hover:bg-muted'
            )}
          >
            {category.charAt(0) + category.slice(1).toLowerCase()}
          </button>
        ))}
      </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide pr-2">
        {isLoading && items.length === 0 ? (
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
                <div className="h-6 w-3/4 bg-muted rounded mb-2" />
                <div className="h-4 w-full bg-muted rounded mb-4" />
                <div className="h-10 w-full bg-muted rounded-xl" />
              </Card>
            ))}
          </div>
        ) : items.length === 0 ? (
          <Card className="text-center py-12">
            <Lightbulb className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground mb-2">No drafts or primers in this category yet</p>
            <p className="text-muted-foreground text-sm mb-4">
              Be the first to share your idea!
            </p>
            {isAuthenticated && (
              <Link href="/create?type=draft">
                <Button>Create Draft</Button>
              </Link>
            )}
          </Card>
        ) : (
          <div className="space-y-6">
            {items.map((item, index) => (
              <div
                key={item.data.id}
                className="animate-fade-in"
                style={{ animationDelay: `${index * 0.05}s` }}
              >
                {item.kind === 'draft' ? (
                  <DraftCard
                    draft={item.data}
                    onUpdate={(updated) =>
                      setItems((prev) =>
                        prev.map((entry) =>
                          entry.kind === 'draft' && entry.data.id === updated.id
                            ? { ...entry, data: updated }
                            : entry
                        )
                      )
                    }
                  />
                ) : (
                  <PrimerCard
                    primer={item.data}
                    onUpdate={(updated) =>
                      setItems((prev) =>
                        prev.map((entry) =>
                          entry.kind === 'primer' && entry.data.id === updated.id
                            ? { ...entry, data: updated }
                            : entry
                        )
                      )
                    }
                  />
                )}
              </div>
            ))}

            {hasMore && (
              <div className="flex justify-center pt-4">
                <Button variant="secondary" onClick={loadMore} isLoading={isLoading}>
                  Load more
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
