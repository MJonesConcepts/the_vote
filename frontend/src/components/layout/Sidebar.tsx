'use client';

import Link from 'next/link';
import { TrendingUp, Users, Hash } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useEffect, useState } from 'react';
import { feed, users, type TrendingHashtag, type User } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

export function Sidebar() {
  const { isAuthenticated } = useAuthStore();
  const [trending, setTrending] = useState<TrendingHashtag[]>([]);
  const [suggested, setSuggested] = useState<User[]>([]);

  useEffect(() => {
    // Fetch trending hashtags
    feed.getTrendingHashtags(5).then((res) => {
      setTrending(res.data);
    }).catch(() => {});

    // Fetch suggested users if authenticated
    if (isAuthenticated) {
      users.getSuggested(3).then((res) => {
        setSuggested(res.data);
      }).catch(() => {});
    }
  }, [isAuthenticated]);

  return (
    <aside className="hidden lg:block w-80 space-y-6">
      {/* Trending */}
      <Card>
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-5 h-5 text-primary" />
          <h3 className="font-display font-semibold text-foreground">Trending</h3>
        </div>
        <div className="space-y-3">
          {trending.length > 0 ? (
            trending.map((tag) => (
              <Link
                key={tag.id}
                href={`/feed/hashtag/${tag.tag}`}
                className="flex items-center justify-between p-2 -mx-2 rounded-lg hover:bg-muted transition-all"
              >
                <div className="flex items-center gap-2">
                  <Hash className="w-4 h-4 text-muted-foreground" />
                  <span className="font-medium text-foreground">{tag.tag}</span>
                </div>
                <span className="text-xs text-muted-foreground">{tag.usageCount} posts</span>
              </Link>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">No trending topics yet</p>
          )}
        </div>
      </Card>

      {/* Suggested Users */}
      {isAuthenticated && suggested.length > 0 && (
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-5 h-5 text-primary" />
            <h3 className="font-display font-semibold text-foreground">Who to Follow</h3>
          </div>
          <div className="space-y-4">
            {suggested.map((user) => (
              <Link
                key={user.id}
                href={`/profile/${user.username}`}
                className="flex items-center gap-3 p-2 -mx-2 rounded-lg hover:bg-muted transition-all"
              >
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center text-white font-semibold">
                  {user.displayName.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-foreground truncate">{user.displayName}</p>
                  <p className="text-sm text-muted-foreground truncate">@{user.username}</p>
                </div>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {/* Footer Links */}
      <div className="text-xs text-muted-foreground space-x-3">
        <Link href="/about" className="hover:text-muted-foreground">About</Link>
        <Link href="/privacy" className="hover:text-muted-foreground">Privacy</Link>
        <Link href="/terms" className="hover:text-muted-foreground">Terms</Link>
        <span>© 2024 The Vote</span>
      </div>
    </aside>
  );
}
