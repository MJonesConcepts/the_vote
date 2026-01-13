'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { clsx } from 'clsx';
import { Lightbulb, Plus, Filter } from 'lucide-react';

import { PrimerCard } from '@/components/feed';
import { Card, Button } from '@/components/ui';
import { primers, type Primer } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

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

export default function PrimersPage() {
  const { isAuthenticated } = useAuthStore();
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [items, setItems] = useState<Primer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const loadPrimers = async (pageNum: number = 1, append: boolean = false) => {
    try {
      setIsLoading(true);
      const category = selectedCategory === 'ALL' ? undefined : selectedCategory;
      const response = await primers.getFeed(pageNum, 20, category);

      if (append) {
        setItems((prev) => [...prev, ...response.data]);
      } else {
        setItems(response.data);
      }
      setHasMore(response.pagination.hasNext ?? response.pagination.hasMore ?? false);
    } catch (error) {
      console.error('Failed to load primers:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setPage(1);
    loadPrimers(1);
  }, [selectedCategory]);

  const loadMore = () => {
    const nextPage = page + 1;
    setPage(nextPage);
    loadPrimers(nextPage, true);
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-yay/20 flex items-center justify-center">
              <Lightbulb className="w-6 h-6 text-yay" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-foreground">
                Primers
              </h1>
              <p className="text-muted-foreground">Ideas waiting to become propositions</p>
            </div>
          </div>

          {isAuthenticated && (
            <Link href="/create?type=primer">
              <Button>
                <Plus className="w-4 h-4 mr-2" />
                New Primer
              </Button>
            </Link>
          )}
        </div>

        {/* Category filter */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 hide-scrollbar">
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

        {/* Primers list */}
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
            <p className="text-muted-foreground mb-2">No primers in this category yet</p>
            <p className="text-muted-foreground text-sm mb-4">
              Be the first to share your idea!
            </p>
            {isAuthenticated && (
              <Link href="/create?type=primer">
                <Button>Create Primer</Button>
              </Link>
            )}
          </Card>
        ) : (
          <div className="space-y-6">
            {items.map((item, index) => (
              <div
                key={item.id}
                className="animate-fade-in"
                style={{ animationDelay: `${index * 0.05}s` }}
              >
                <PrimerCard primer={item} />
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
