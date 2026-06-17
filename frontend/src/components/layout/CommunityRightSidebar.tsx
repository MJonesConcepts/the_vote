'use client';

/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Search } from 'lucide-react';
import { Card, Avatar } from '@/components/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { communities, memos as memoApi, type Conversation, type CommunityPost } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

interface Props {
  communityId: string;
  memberIds: string[];
}

export function CommunityRightSidebar({ communityId, memberIds }: Props) {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [loadingMemos, setLoadingMemos] = useState(false);
  const [loadingPosts, setLoadingPosts] = useState(false);

  const memberSet = useMemo(() => new Set(memberIds), [memberIds]);

  // Fetch memos and filter to community members
  useEffect(() => {
    if (!isAuthenticated) { setConversations([]); return; }
    setLoadingMemos(true);
    memoApi.getConversations(1, 50)
      .then(res => {
        const rows = Array.isArray(res.data) ? res.data : [];
        const filtered = memberSet.size > 0
          ? rows.filter(c => memberSet.has(c.otherUser?.id ?? ''))
          : rows;
        setConversations(filtered.slice(0, 3));
      })
      .catch(() => {})
      .finally(() => setLoadingMemos(false));
  }, [isAuthenticated, memberSet]);

  // Fetch recent community posts
  useEffect(() => {
    if (!communityId) return;
    setLoadingPosts(true);
    communities.getPosts(communityId, 1)
      .then(res => {
        const rows = Array.isArray(res.data) ? res.data : [];
        setCommunityPosts(rows.slice(0, 3));
      })
      .catch(() => {})
      .finally(() => setLoadingPosts(false));
  }, [communityId]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  return (
    <aside className="hidden xl:flex xl:w-72 flex-shrink-0 h-full min-h-0 overflow-y-auto scrollbar-hide flex-col space-y-4 p-4 border-l border-border">

      {/* Search */}
      <Card className="p-4">
        <form onSubmit={handleSearch} className="flex items-center gap-2 rounded-lg bg-[#DCEAE0] px-3 h-10 dark:bg-muted">
          <button type="submit" className="text-muted-foreground hover:text-foreground transition-colors shrink-0">
            <Search className="w-4 h-4" />
          </button>
          <input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search Iswi-Linc..."
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
          />
        </form>
      </Card>

      {/* Memos with community members */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <img src="/nav/messaging_a.png" alt="" className="dark:hidden" />
            <img src="/nav/messaging_a_drk.png" alt="" className="hidden dark:block" />
          </div>
          <h3 className="font-semibold text-foreground">Memos</h3>
        </div>
        <div className="space-y-3">
          {loadingMemos ? (
            <p className="text-xs text-muted-foreground">Loading…</p>
          ) : conversations.length === 0 ? (
            <p className="text-xs text-muted-foreground">No memos with members yet</p>
          ) : conversations.map(c => {
            const other = c.otherUser ?? {};
            const name = other.displayName || other.username || 'Unknown';
            const memo = c.lastMemo;
            const fallback: Record<string, string> = { IMAGE: 'Sent an image', VIDEO: 'Sent a video', AUDIO: 'Sent audio', CALL: 'Started a call' };
            const text = (memo?.content || '').trim() || fallback[String(memo?.memoType || '').toUpperCase()] || 'Started a memo thread';
            const time = c.lastMemoAt ? formatDistanceToNow(new Date(c.lastMemoAt), { addSuffix: true }) : '';
            const unread = Number(c.unreadCount || 0) > 0;
            return (
              <Link
                key={c.id}
                href={other.id ? `/memos?user=${encodeURIComponent(other.id)}` : '/memos'}
                className={`block p-3 rounded-lg text-sm transition-colors ${unread ? 'bg-red-600/5 border-l-2 border-red-600' : 'bg-muted hover:bg-muted/80'}`}
              >
                <div className="flex items-center gap-2">
                  <Avatar userId={other.id} src={other.avatar} name={name} size="sm" className="w-7 h-7" />
                  <p className="font-medium text-foreground flex-1 truncate">{name}</p>
                  {time && <p className="text-muted-foreground text-xs">{time}</p>}
                </div>
                <p className="text-muted-foreground text-xs mt-1 truncate">{text}</p>
              </Link>
            );
          })}
        </div>
      </Card>

      {/* Recent community posts */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <img src="/nav/associates_a.png" alt="" className="dark:hidden" />
            <img src="/nav/associates_a_drk.png" alt="" className="hidden dark:block" />
          </div>
          <h3 className="font-semibold text-foreground">Members&apos; Posts</h3>
        </div>
        <div className="space-y-3">
          {loadingPosts ? (
            <p className="text-xs text-muted-foreground">Loading…</p>
          ) : communityPosts.length === 0 ? (
            <p className="text-xs text-muted-foreground">No posts yet</p>
          ) : communityPosts.map(post => {
            const author = post.author ?? {};
            const name = author.displayName || author.username || 'Unknown';
            const time = post.createdAt ? formatDistanceToNow(new Date(post.createdAt), { addSuffix: true }) : '';
            const content = (() => {
              try {
                const p = JSON.parse(post.content);
                return p?.type === 'richtext' ? String(p.text || '') : post.content;
              } catch { return post.content; }
            })();
            return (
              <div key={post.id} className="p-3 rounded-lg bg-muted space-y-1 text-sm">
                <div className="flex items-center gap-2">
                  <Link href={author.username ? `/profile/${encodeURIComponent(author.username)}` : '#'} className="flex items-center gap-2 flex-1 min-w-0 hover:opacity-80">
                    <Avatar userId={author.id} src={author.avatar} name={name} size="sm" className="w-7 h-7 shrink-0" />
                    <p className="font-medium text-foreground truncate">{name}</p>
                  </Link>
                  {time && <p className="text-muted-foreground text-xs shrink-0">{time}</p>}
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>Yay {post._count?.yays ?? 0}</span>
                  <span>|</span>
                  <span>Nay {post._count?.nays ?? 0}</span>
                </div>
                <p className="text-muted-foreground text-xs line-clamp-2">{content}</p>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Sponsored */}
      <Card className="p-4 bg-gradient-to-br from-primary/10 to-accent/10 border-2 border-dashed border-primary/30">
        <h3 className="font-semibold text-foreground mb-3">Sponsored</h3>
        <div className="space-y-3">
          <div className="bg-card/60 rounded p-3 cursor-pointer hover:bg-card transition-colors">
            <p className="text-xs font-medium text-primary mb-1">Featured Ad</p>
            <p className="text-sm text-foreground line-clamp-2">Discover amazing comicbooks and collectables @ Angry Note Comics</p>
          </div>
          <div className="bg-card/60 rounded p-3 cursor-pointer hover:bg-card transition-colors">
            <p className="text-xs font-medium text-primary mb-1">Featured Ad</p>
            <p className="text-sm text-foreground line-clamp-2">Decentralized voting is the way to true democracy, Iswi-Linc is your first glimpse</p>
          </div>
        </div>
      </Card>

    </aside>
  );
}

export default CommunityRightSidebar;
