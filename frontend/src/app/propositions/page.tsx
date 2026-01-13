'use client';

import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { Vote, CheckCircle2, Clock } from 'lucide-react';

import { PropositionCard } from '@/components/feed';
import { Card, Button } from '@/components/ui';
import { propositions, type Proposition } from '@/lib/api';

type TabType = 'active' | 'results';

export default function PropositionsPage() {
  const [activeTab, setActiveTab] = useState<TabType>('active');
  const [items, setItems] = useState<Proposition[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const loadPropositions = async (pageNum: number = 1, append: boolean = false) => {
    try {
      setIsLoading(true);
      const response = activeTab === 'active'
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

  useEffect(() => {
    setPage(1);
    loadPropositions(1);
  }, [activeTab]);

  const loadMore = () => {
    const nextPage = page + 1;
    setPage(nextPage);
    loadPropositions(nextPage, true);
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center">
            <Vote className="w-6 h-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">
              Propositions
            </h1>
            <p className="text-muted-foreground">Vote on what matters</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 p-1 bg-card/50 rounded-xl w-fit">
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

        {/* Propositions list */}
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
                <PropositionCard proposition={item} />
              </div>
            ))}

            {/* Load more */}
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
