'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { clsx } from 'clsx';
import {
  Search as SearchIcon,
  X,
  User,
  FileText,
  Lightbulb,
  Vote,
  Hash,
  TrendingUp,
  Clock,
} from 'lucide-react';

import { Card, Button, Avatar } from '@/components/ui';
import PostCard from '@/components/feed/PostCard';
import { PrimerCard } from '@/components/feed/PrimerCard';
import { PropositionCard } from '@/components/feed/PropositionCard';
import { search, feed, type User as UserType, type Post, type Primer, type Proposition, type TrendingHashtag } from '@/lib/api';

type SearchType = 'all' | 'users' | 'posts' | 'primers' | 'propositions' | 'hashtags';

export default function SearchPage() {
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [activeType, setActiveType] = useState<SearchType>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<{
    users: UserType[];
    posts: Post[];
    primers: Primer[];
    propositions: Proposition[];
    hashtags: TrendingHashtag[];
  }>({
    users: [],
    posts: [],
    primers: [],
    propositions: [],
    hashtags: [],
  });
  const [trending, setTrending] = useState<TrendingHashtag[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  // Load trending and recent searches on mount
  useEffect(() => {
    feed.getTrendingHashtags(10).then((res) => setTrending(res.data)).catch(() => {});

    // Load recent searches from localStorage
    const saved = localStorage.getItem('recentSearches');
    if (saved) {
      setRecentSearches(JSON.parse(saved));
    }
  }, []);

  // Search when query changes
  const performSearch = useCallback(async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setResults({ users: [], posts: [], primers: [], propositions: [], hashtags: [] });
      return;
    }

    setIsLoading(true);

    try {
      const response = await search.query(searchQuery, activeType);
      setResults(response.data);

      // Save to recent searches
      setRecentSearches((prev) => {
        const next = [searchQuery, ...prev.filter((s) => s !== searchQuery)].slice(0, 5);
        localStorage.setItem('recentSearches', JSON.stringify(next));
        return next;
      });
    } catch (error) {
      console.error('Search failed:', error);
    } finally {
      setIsLoading(false);
    }
  }, [activeType]);

  // Read initial query from URL on the client to avoid static export failures.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const q = new URLSearchParams(window.location.search).get('q') || '';
    if (!q) return;
    setQuery(q);
    performSearch(q);
  }, [performSearch]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      router.push(`/search?q=${encodeURIComponent(query)}`);
      performSearch(query);
    }
  };

  const handleClearSearch = () => {
    setQuery('');
    setResults({ users: [], posts: [], primers: [], propositions: [], hashtags: [] });
    router.push('/search');
  };

  const handleRemoveRecent = (term: string) => {
    const newRecent = recentSearches.filter((s) => s !== term);
    setRecentSearches(newRecent);
    localStorage.setItem('recentSearches', JSON.stringify(newRecent));
  };

  const totalResults =
    results.users.length +
    results.posts.length +
    results.primers.length +
    results.propositions.length +
    results.hashtags.length;

  const showResults = query.trim() && totalResults > 0;
  const showEmpty = query.trim() && !isLoading && totalResults === 0;
  const showDiscovery = !query.trim();

  const tabs = [
    { id: 'all', label: 'All', icon: SearchIcon },
    { id: 'users', label: 'People', icon: User },
    { id: 'posts', label: 'Posts', icon: FileText },
    { id: 'primers', label: 'Primers', icon: Lightbulb },
    { id: 'propositions', label: 'Propositions', icon: Vote },
    { id: 'hashtags', label: 'Hashtags', icon: Hash },
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="space-y-6">
        {/* Search Header */}
        <form onSubmit={handleSearch}>
          <div className="relative">
            <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search The Vote..."
              className="input-field pl-12 pr-12 py-4 text-lg"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="absolute right-4 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-muted-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </form>

        {/* Tabs */}
        {(showResults || isLoading) && (
          <div className="flex gap-1 overflow-x-auto pb-2 hide-scrollbar">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveType(tab.id as SearchType);
                  performSearch(query);
                }}
                className={clsx(
                  'flex items-center gap-2 px-4 py-2 rounded-xl whitespace-nowrap transition-all',
                  activeType === tab.id
                    ? 'bg-primary text-white'
                    : 'bg-muted text-muted-foreground hover:text-foreground'
                )}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* Loading */}
        {isLoading && (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="animate-pulse" padding="none">
                <div className="h-24" />
              </Card>
            ))}
          </div>
        )}

        {/* Results */}
        {showResults && !isLoading && (
          <div className="space-y-6">
            {/* Users */}
            {(activeType === 'all' || activeType === 'users') && results.users.length > 0 && (
              <div>
                {activeType === 'all' && (
                  <h2 className="text-lg font-semibold text-foreground mb-3 flex items-center gap-2">
                    <User className="w-5 h-5" />
                    People
                  </h2>
                )}
                <div className="space-y-2">
                  {results.users.slice(0, activeType === 'all' ? 3 : undefined).map((user) => (
                    <Link key={user.id} href={`/profile/${user.username}`}>
                      <Card hover className="flex items-center gap-4">
                        <Avatar userId={user.id} src={user.avatar} name={user.displayName} size="lg" />
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-foreground truncate">
                            {user.displayName}
                          </p>
                          <p className="text-muted-foreground truncate">@{user.username}</p>
                        </div>
                        <Button variant="secondary" size="sm">
                          View
                        </Button>
                      </Card>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Posts */}
            {(activeType === 'all' || activeType === 'posts') && results.posts.length > 0 && (
              <div>
                {activeType === 'all' && (
                  <h2 className="text-lg font-semibold text-foreground mb-3 flex items-center gap-2">
                    <FileText className="w-5 h-5" />
                    Posts
                  </h2>
                )}
                <div className="space-y-4">
                  {results.posts.slice(0, activeType === 'all' ? 2 : undefined).map((post) => (
                    <PostCard key={post.id} post={post} />
                  ))}
                </div>
              </div>
            )}

            {/* Primers */}
            {(activeType === 'all' || activeType === 'primers') && results.primers.length > 0 && (
              <div>
                {activeType === 'all' && (
                  <h2 className="text-lg font-semibold text-foreground mb-3 flex items-center gap-2">
                    <Lightbulb className="w-5 h-5" />
                    Primers
                  </h2>
                )}
                <div className="space-y-4">
                  {results.primers.slice(0, activeType === 'all' ? 2 : undefined).map((primer) => (
                    <PrimerCard key={primer.id} primer={primer} />
                  ))}
                </div>
              </div>
            )}

            {/* Propositions */}
            {(activeType === 'all' || activeType === 'propositions') && results.propositions.length > 0 && (
              <div>
                {activeType === 'all' && (
                  <h2 className="text-lg font-semibold text-foreground mb-3 flex items-center gap-2">
                    <Vote className="w-5 h-5" />
                    Propositions
                  </h2>
                )}
                <div className="space-y-4">
                  {results.propositions.slice(0, activeType === 'all' ? 2 : undefined).map((prop) => (
                    <PropositionCard key={prop.id} proposition={prop} />
                  ))}
                </div>
              </div>
            )}

            {/* Hashtags */}
            {(activeType === 'all' || activeType === 'hashtags') && results.hashtags.length > 0 && (
              <div>
                {activeType === 'all' && (
                  <h2 className="text-lg font-semibold text-foreground mb-3 flex items-center gap-2">
                    <Hash className="w-5 h-5" />
                    Hashtags
                  </h2>
                )}
                <Card>
                  <div className="space-y-2">
                    {results.hashtags.map((tag) => (
                      <Link
                        key={tag.id}
                        href={`/feed/hashtag/${tag.tag}`}
                        className="flex items-center justify-between p-3 -mx-3 rounded-xl hover:bg-muted transition-all"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                            <Hash className="w-5 h-5 text-muted-foreground" />
                          </div>
                          <span className="font-medium text-foreground">#{tag.tag}</span>
                        </div>
                        <span className="text-sm text-muted-foreground">{tag.usageCount} posts</span>
                      </Link>
                    ))}
                  </div>
                </Card>
              </div>
            )}
          </div>
        )}

        {/* Empty state */}
        {showEmpty && (
          <Card className="text-center py-12">
            <SearchIcon className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground mb-2">
              No results found for &quot;{query}&quot;
            </p>
            <p className="text-muted-foreground text-sm">Try different keywords or check your spelling</p>
          </Card>
        )}

        {/* Discovery (no query) */}
        {showDiscovery && (
          <div className="space-y-6">
            {/* Recent Searches */}
            {recentSearches.length > 0 && (
              <Card>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-semibold text-foreground flex items-center gap-2">
                    <Clock className="w-5 h-5" />
                    Recent Searches
                  </h2>
                  <button
                    onClick={() => {
                      setRecentSearches([]);
                      localStorage.removeItem('recentSearches');
                    }}
                    className="text-sm text-muted-foreground hover:text-muted-foreground"
                  >
                    Clear all
                  </button>
                </div>
                <div className="space-y-2">
                  {recentSearches.map((term) => (
                    <div
                      key={term}
                      className="flex items-center justify-between p-2 -mx-2 rounded-lg hover:bg-muted"
                    >
                      <button
                        onClick={() => {
                          setQuery(term);
                          router.push(`/search?q=${encodeURIComponent(term)}`);
                          performSearch(term);
                        }}
                        className="flex items-center gap-3 flex-1"
                      >
                        <Clock className="w-4 h-4 text-muted-foreground" />
                        <span className="text-muted-foreground">{term}</span>
                      </button>
                      <button
                        onClick={() => handleRemoveRecent(term)}
                        className="p-1 text-muted-foreground hover:text-muted-foreground"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* Trending */}
            {trending.length > 0 && (
              <Card>
                <h2 className="font-semibold text-foreground mb-4 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-primary" />
                  Trending Topics
                </h2>
                <div className="space-y-2">
                  {trending.map((tag, index) => (
                    <Link
                      key={tag.id}
                      href={`/feed/hashtag/${tag.tag}`}
                      className="flex items-center gap-4 p-2 -mx-2 rounded-lg hover:bg-muted transition-all"
                    >
                      <span className="w-6 text-center text-muted-foreground font-medium">
                        {index + 1}
                      </span>
                      <div className="flex-1">
                        <p className="font-medium text-foreground">#{tag.tag}</p>
                        <p className="text-sm text-muted-foreground">{tag.usageCount} posts</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
