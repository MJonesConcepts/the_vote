'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow, differenceInDays, differenceInHours } from 'date-fns';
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
import { propositions, type Proposition, type VoteOption } from '@/lib/api';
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
  'OTHER',
];

export default function BallotBoxPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();
  const [items, setItems] = useState<Proposition[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [hasMore, setHasMore] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [votingStates, setVotingStates] = useState<Record<string, boolean>>({});
  const observerTarget = useRef<HTMLDivElement | null>(null);
  
  // Use refs for stable observer
  const pageRef = useRef(1);
  const loadingRef = useRef(false);
  const hasMoreRef = useRef(true);

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  };

  const loadPropositions = useCallback(async (pageNum: number, append: boolean = false, category?: string) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setIsLoading(true);

    try {
      // Get active propositions only
      const response = await propositions.getActive(pageNum, 10);
      let newItems = response.data || [];

      // Filter by category if not ALL
      if (category && category !== 'ALL') {
        newItems = newItems.filter(p => p.category === category);
      }

      if (append) {
        setItems((prev) => [...prev, ...newItems]);
      } else {
        setItems(newItems);
      }
      
      const hasNext = response.pagination?.hasNext ?? response.pagination?.hasMore ?? false;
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
  }, []);

  // Initial load and category change
  useEffect(() => {
    pageRef.current = 1;
    hasMoreRef.current = true;
    setItems([]);
    setHasMore(true);
    setIsInitialLoad(true);
    loadPropositions(1, false, selectedCategory);
  }, [selectedCategory, loadPropositions]);

  // Infinite scroll observer
  useEffect(() => {
    const target = observerTarget.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMoreRef.current && !loadingRef.current) {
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

  const handleVote = async (proposition: Proposition, optionId: string) => {
    if (!isAuthenticated) {
      showToast('Please login to vote');
      setTimeout(() => router.push('/auth/login'), 1500);
      return;
    }

    if (proposition.userVote || votingStates[proposition.id]) return;

    setVotingStates(prev => ({ ...prev, [proposition.id]: true }));

    try {
      const response = await propositions.vote(proposition.id, optionId);
      
      // Update the local state with the new vote data
      setItems(prev => prev.map(p => {
        if (p.id === proposition.id) {
          return {
            ...p,
            options: response.data.options,
            totalVotes: response.data.totalVotes,
            userVote: { optionId, isAnonymous: false },
          };
        }
        return p;
      }));
      
      showToast('Vote recorded!');
    } catch (error: any) {
      console.error('Failed to vote:', error);
      showToast(error.message || 'Failed to vote');
    } finally {
      setVotingStates(prev => ({ ...prev, [proposition.id]: false }));
    }
  };

  const getTimeLeft = (votingEndsAt: string) => {
    const endDate = new Date(votingEndsAt);
    const daysLeft = differenceInDays(endDate, new Date());
    const hoursLeft = differenceInHours(endDate, new Date());
    
    if (daysLeft > 0) return `${daysLeft} day${daysLeft !== 1 ? 's' : ''} left`;
    if (hoursLeft > 0) return `${hoursLeft} hour${hoursLeft !== 1 ? 's' : ''} left`;
    return 'Ending soon';
  };

  const getOptionColor = (index: number) => {
    const colors = [
      'from-primary to-primary/80',
      'from-blue-500 to-blue-600',
      'from-amber-500 to-amber-600',
      'from-purple-500 to-purple-600',
      'from-rose-500 to-rose-600',
      'from-teal-500 to-teal-600',
    ];
    return colors[index % colors.length];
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
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center">
            <Box className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Ballot Box</h1>
            <p className="text-sm text-muted-foreground">Vote on active propositions</p>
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
                {selectedCategory === 'ALL' ? 'All Categories' : selectedCategory}
              </span>
              <ChevronDown className={clsx('w-4 h-4 text-muted-foreground transition-transform', showCategoryDropdown && 'rotate-180')} />
            </button>
            
            {showCategoryDropdown && (
              <div className="absolute right-0 mt-2 w-48 bg-card border border-border rounded-xl shadow-lg z-20 py-2 max-h-64 overflow-y-auto">
                {categories.map(cat => (
                  <button
                    key={cat}
                    onClick={() => {
                      setSelectedCategory(cat);
                      setShowCategoryDropdown(false);
                    }}
                    className={clsx(
                      'w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors',
                      selectedCategory === cat ? 'text-primary font-medium' : 'text-foreground'
                    )}
                  >
                    {cat === 'ALL' ? 'All Categories' : cat.charAt(0) + cat.slice(1).toLowerCase()}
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
            <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Info banner */}
      <Card className="p-4 mb-4 flex-shrink-0 bg-gradient-to-r from-primary/10 to-accent/10 border-primary/20">
        <div className="flex items-center gap-3">
          <Vote className="w-6 h-6 text-primary" />
          <div>
            <p className="font-medium text-foreground">Your voice matters!</p>
            <p className="text-sm text-muted-foreground">
              Cast your vote on community propositions. Each vote shapes our collective future.
            </p>
          </div>
        </div>
      </Card>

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
            <p className="text-muted-foreground mb-2">No active propositions</p>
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
            {items.map((proposition) => {
              const hasVoted = !!proposition.userVote;
              const isVoting = votingStates[proposition.id];

              return (
                <Card key={proposition.id} className="p-6 animate-fade-in">
                  {/* Header */}
                  <div className="flex items-start justify-between mb-4">
                    <Link
                      href={`/profile/${proposition.author?.username || 'anonymous'}`}
                      className="flex items-center gap-3"
                    >
                      <Avatar
                        src={proposition.author?.avatar}
                        name={proposition.author?.displayName || 'Anonymous'}
                        size="md"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground hover:underline">
                            {proposition.isAnonymous ? 'Anonymous' : proposition.author?.displayName || 'User'}
                          </span>
                          {proposition.author?.isVerified && (
                            <span className="text-primary">✓</span>
                          )}
                        </div>
                        <span className="text-sm text-muted-foreground">
                          {formatDistanceToNow(new Date(proposition.createdAt), { addSuffix: true })}
                        </span>
                      </div>
                    </Link>

                    <div className="flex items-center gap-2">
                      <span className="badge bg-muted text-muted-foreground text-xs">
                        {proposition.category}
                      </span>
                      <span className="badge bg-primary/10 text-primary border border-primary/30 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {getTimeLeft(proposition.votingEndsAt)}
                      </span>
                    </div>
                  </div>

                  {/* Title & Content */}
                  <Link href={`/propositions/${proposition.id}`}>
                    <h3 className="text-xl font-semibold text-foreground mb-2 hover:text-primary transition-colors">
                      {proposition.title}
                    </h3>
                    <p className="text-muted-foreground whitespace-pre-wrap mb-4 line-clamp-2">
                      {proposition.content}
                    </p>
                  </Link>

                  {/* Vote Options */}
                  <div className="space-y-3 mb-4">
                    {proposition.options?.map((option, index) => {
                      const isSelected = proposition.userVote?.optionId === option.id;
                      const showResults = hasVoted;

                      return (
                        <button
                          key={option.id}
                          onClick={() => !hasVoted && handleVote(proposition, option.id)}
                          disabled={isVoting || hasVoted}
                          className={clsx(
                            'w-full relative overflow-hidden rounded-xl transition-all duration-300',
                            'border-2',
                            isSelected
                              ? 'border-primary bg-primary/10'
                              : 'border-border hover:border-primary/50 bg-muted/30',
                            !hasVoted && 'hover:bg-muted/50 cursor-pointer',
                            (hasVoted || isVoting) && 'cursor-default'
                          )}
                        >
                          {/* Progress bar */}
                          {showResults && (
                            <div
                              className={clsx(
                                'absolute inset-0 bg-gradient-to-r opacity-20 transition-all duration-500',
                                getOptionColor(index)
                              )}
                              style={{ width: `${option.percentage || 0}%` }}
                            />
                          )}

                          <div className="relative flex items-center justify-between px-4 py-3">
                            <div className="flex items-center gap-3">
                              {isSelected && (
                                <CheckCircle2 className="w-5 h-5 text-primary" />
                              )}
                              <span className={clsx(
                                'font-medium',
                                isSelected ? 'text-primary' : 'text-foreground'
                              )}>
                                {option.text}
                              </span>
                            </div>

                            {showResults && (
                              <div className="flex items-center gap-3">
                                <span className="text-sm text-muted-foreground">
                                  {option.voteCount || 0} vote{(option.voteCount || 0) !== 1 ? 's' : ''}
                                </span>
                                <span className={clsx(
                                  'font-semibold min-w-[50px] text-right',
                                  isSelected ? 'text-primary' : 'text-foreground'
                                )}>
                                  {(option.percentage || 0).toFixed(1)}%
                                </span>
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Footer */}
                  <div className="flex items-center justify-between pt-4 border-t border-border">
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Users className="w-4 h-4" />
                        <span className="text-sm">{proposition.totalVotes || 0} votes</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {!hasVoted && !isVoting && (
                        <span className="text-sm text-primary">Click an option to vote</span>
                      )}
                      {isVoting && (
                        <span className="text-sm text-muted-foreground flex items-center gap-2">
                          <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                          Voting...
                        </span>
                      )}
                      {hasVoted && (
                        <span className="text-sm text-accent flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" />
                          Voted
                        </span>
                      )}
                      <Link
                        href={`/propositions/${proposition.id}`}
                        className="text-sm text-primary hover:text-primary/80 ml-2"
                      >
                        View details →
                      </Link>
                    </div>
                  </div>
                </Card>
              );
            })}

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
                <p className="text-sm text-muted-foreground">You've seen all active propositions</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
