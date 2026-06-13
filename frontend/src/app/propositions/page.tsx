'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { clsx } from 'clsx';
import { Vote, CheckCircle2, Clock, Plus, RefreshCw } from 'lucide-react';

import { PropositionCard } from '@/components/feed';
import { Card, Button } from '@/components/ui';
import ThemeToggleInline from '@/components/ui/ThemeToggleInline';
import { propositions, type Proposition } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

type TabType = 'active' | 'results';

export default function PropositionsPage() {
  const { isAuthenticated, user } = useAuthStore();

  const [activeTab, setActiveTab] = useState<TabType>('active');
  const [items, setItems] = useState<Proposition[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [time, setTime] = useState('');
  const [hideMobileTopStack, setHideMobileTopStack] = useState(false);
  const loadPropositions = async (pageNum: number = 1, append: boolean = false) => {
    try {
      setIsLoading(true);

      // ✅ use existing getFeed() and filter by status
      const response =
  activeTab === 'active'
    ? await propositions.getActive(pageNum, 20)
    : await propositions.getResults(pageNum, 20);
      if (append) {
        setItems((prev) => [...prev, ...response.data]);
      } else {
        setItems(response.data);
      }

      setHasMore(response.pagination.hasNext ?? response.pagination.hasMore ?? false);
    } catch (error) {
      console.error('Failed to load propositions:', error);
    } finally {
      setIsLoading(false);
    }
  };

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

  useEffect(() => {
    setPage(1);
    loadPropositions(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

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
    loadPropositions(nextPage, true);
  };

  const handleRefresh = () => {
    setPage(1);
    loadPropositions(1, false);
  };

  return (
    
      <div className="flex flex-col h-full min-h-0  ">
        <div
          className={`overflow-hidden transition-all duration-300 ease-out ${
            hideMobileTopStack
              ? 'max-h-0 opacity-0 -translate-y-2 pointer-events-none md:max-h-[220px] md:opacity-100 md:translate-y-0 md:pointer-events-auto'
              : 'max-h-[220px] opacity-100 translate-y-0'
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
              <img src="/nav/props_a.png" alt="" className="w-8 text-primary translate-x-full dark:hidden" />
              <img src="/nav/props_a_drk.png" alt="" className="hidden w-8 text-primary translate-x-full dark:block" />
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
                <img src="/nav/props_a.png" alt="" className="w-9 text-primary dark:hidden" />
                <img src="/nav/props_a_drk.png" alt="" className="hidden w-9 text-primary dark:block" />
              </div>
              <div>
                <h1 className="text-2xl font-display font-bold text-[#3C6F4D]">Propositions</h1>
              </div>
            </div>

            <ThemeToggleInline className="shrink-0 text-center md:text-left hidden md:block" />
          </div>

          {isAuthenticated && (
            <Link
              href="/create?type=proposition"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#30AD08] px-3 text-sm font-medium text-white transition-colors hover:bg-[#278F07]"
            >
                <Plus className="w-4 h-4" />
                New Proposition
            </Link>
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-2 p-1 bg-card/50 rounded-xl w-fit">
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

        {/* Propositions list */}
        <div
          className="flex-1 min-h-0 overflow-y-auto scrollbar-hide pr-2"
        >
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
            <Card className="text-center py-12">
              <Vote className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground mb-2">
                {activeTab === 'active'
                  ? 'No active propositions right now'
                  : 'No closed propositions yet'}
              </p>
              <p className="text-muted-foreground text-sm">
                {activeTab === 'active'
                  ? 'Check back later or create a primer to start one!'
                  : 'Active propositions will appear here once voting ends'}
              </p>
            </Card>
          ) : (
            <div className="space-y-6">
              {items.map((item, index) => (
                <div
                  key={item.id}
                  className="animate-fade-in"
                  style={{ animationDelay: `${index * 0.05}s` }}
                >
                  <PropositionCard
                    proposition={item}
                    onUpdate={(updated) =>
                      setItems((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
                    }
                  />
                </div>
              ))}

              {hasMore && (
                <div className="flex justify-center pt-4">
                  <Button
                    variant="secondary"
                    onClick={loadMore}
                    isLoading={isLoading}
                  >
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
