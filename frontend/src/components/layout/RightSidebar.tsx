'use client';

/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Search } from 'lucide-react';
import { Card, Avatar } from '@/components/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { feed, memos as memoApi, type Conversation, type FeedItem } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

export function RightSidebar() {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [memoConversations, setMemoConversations] = useState<Conversation[]>([]);
  const [isLoadingMemos, setIsLoadingMemos] = useState(false);
  const [memosError, setMemosError] = useState('');
  const [associateItems, setAssociateItems] = useState<FeedItem[]>([]);
  const [isLoadingAssociates, setIsLoadingAssociates] = useState(false);
  const [associatesError, setAssociatesError] = useState('');

  useEffect(() => {
    if (!isAuthenticated) {
      setMemoConversations([]);
      setMemosError('');
      return;
    }

    const load = async () => {
      try {
        setIsLoadingMemos(true);
        setMemosError('');
        const res = await memoApi.getConversations(1, 20);
        const rows = Array.isArray(res.data) ? res.data : [];
        setMemoConversations(rows.slice(0, 3));
      } catch (error) {
        console.error('Failed to load memos:', error);
        setMemosError('Unable to load memos right now.');
      } finally {
        setIsLoadingMemos(false);
      }
    };

    load();
    const interval = window.setInterval(load, 15000);
    return () => window.clearInterval(interval);
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setAssociateItems([]);
      return;
    }

    const loadAssociatesFeed = async () => {
      try {
        setIsLoadingAssociates(true);
        setAssociatesError('');
        const res = await feed.getAssociates(3);
        const items = Array.isArray(res.data) ? res.data : [];
        setAssociateItems(items);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to load associates';
        console.error("Failed to load associates' posts:", error);
        setAssociatesError(msg);
        setAssociateItems([]);
      } finally {
        setIsLoadingAssociates(false);
      }
    };

    loadAssociatesFeed();
  }, [isAuthenticated]);

  const memoCards = useMemo(() => {
    return memoConversations.map((conversation) => {
      const otherUser = conversation.otherUser || {};
      const from = otherUser.displayName || otherUser.username || 'Unknown';
      const memo = conversation.lastMemo;
      const fallbackByType: Record<string, string> = {
        IMAGE: 'Sent an image',
        VIDEO: 'Sent a video',
        AUDIO: 'Sent audio',
        FILE: 'Sent a file',
        CALL: 'Started a call',
      };
      const text =
        (memo?.content || '').trim() ||
        fallbackByType[String(memo?.memoType || '').toUpperCase()] ||
        'Started a memo thread';
      const time = conversation.lastMemoAt
        ? formatDistanceToNow(new Date(conversation.lastMemoAt), { addSuffix: true })
        : '';
      return {
        id: conversation.id,
        from,
        avatar_img: otherUser.avatar || '',
        text,
        time,
        unread: Number(conversation.unreadCount || 0) > 0,
        userId: otherUser.id,
      };
    });
  }, [memoConversations]);

  const associateCards = useMemo(() => {
    const stripUrls = (text: string) => text.replace(/https?:\/\/\S+/gi, '').trim();
    const stripUrlsFromContent = (content?: string | null) => {
      if (!content) return '';
      const raw = String(content);
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.type === 'richtext') {
          const text = typeof parsed.text === 'string' ? parsed.text : '';
          return stripUrls(text);
        }
      } catch {
        // ignore and fall through
      }
      return stripUrls(raw);
    };
    return associateItems.map((item) => {
      const data = item.data ?? item;
      const author = data.author || item.author || {};
      const authorId = String(author.id || author._id || '');
      const createdAt = data.createdAt || item.createdAt;
      const rawContent = typeof data.content === 'string' ? data.content : '';
      const cleanContent = stripUrlsFromContent(rawContent);
      return {
        id: String(data.id || item.id || ''),
        type: String(item.type || data.type || '').toLowerCase(),
        authorName: author.displayName || author.username || 'Unknown',
        authorUsername: author.username || '',
        authorAvatar: author.avatar || '',
        authorId,
        time: createdAt
          ? formatDistanceToNow(new Date(createdAt), { addSuffix: true })
          : '',
        yayCount: data.yayCount ?? 0,
        nayCount: data.nayCount ?? 0,
        title: data.title || '',
        content: cleanContent || rawContent,
        href:
          String(item.type || data.type || '').toLowerCase() === 'primer'
            ? `/primers/${encodeURIComponent(String(data.id || item.id || ''))}`
            : String(item.type || data.type || '').toLowerCase() === 'draft'
              ? `/drafts/${encodeURIComponent(String(data.id || item.id || ''))}`
              : `/posts/${encodeURIComponent(String(data.id || item.id || ''))}`,
      };
    });
  }, [associateItems]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  return (
    <aside className="hidden xl:flex xl:w-72 flex-shrink-0 h-full min-h-0 overflow-y-auto scrollbar-hide flex-col space-y-4">
      {/* Search Card */}
      <Card className="p-4 bg-[#DCEAE0] dark:bg-card">
        <form onSubmit={handleSearch} className="flex items-center gap-2 rounded-lg bg-[#DCEAE0] px-3 h-10 dark:bg-muted">
          <button type="submit" className="text-muted-foreground hover:text-foreground transition-colors shrink-0">
            <Search className="w-4 h-4" />
          </button>
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Iswi-Linc..."
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
          />
        </form>
      </Card>

      {/* Memos Card */}
      <Card className="p-4 bg-[#DCEAE0] dark:bg-card">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <img src="/nav/messaging_a.png" alt="" className="text-lg dark:hidden" />
            <img src="/nav/messaging_a_drk.png" alt="" className="hidden text-lg dark:block" />
          </div>
          <h3 className="font-semibold text-foreground">Memos</h3>
        </div>
        <div className="space-y-3">
          {isLoadingMemos ? (
            <div className="text-xs text-muted-foreground">Loading memos...</div>
          ) : memosError ? (
            <div className="text-xs text-destructive">{memosError}</div>
          ) : memoCards.length === 0 ? (
            <div className="text-xs text-muted-foreground">No memos yet</div>
          ) : (
            memoCards.map((notif) => (
              <Link
                key={notif.id}
                href={notif.userId ? `/memos?user=${encodeURIComponent(notif.userId)}` : '/memos'}
                className={`block p-3 rounded-lg text-sm transition-colors ${
                  notif.unread
                    ? 'bg-red-600/5 border-l-2 border-red-600'
                    : 'bg-[#DCEAE0]/80 hover:bg-[#DCEAE0] dark:bg-muted dark:hover:bg-muted/80'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Avatar userId={notif.userId} src={notif.avatar_img} name={notif.from} size="sm" className="w-7 h-7" />
                  <p className="font-medium text-foreground flex-1 truncate">{notif.from}</p>
                  {notif.time ? (
                    <p className="text-muted-foreground text-xs">{notif.time}</p>
                  ) : null}
                </div>
                <p className="text-muted-foreground text-xs mt-1 truncate">{notif.text}</p>
              </Link>
            ))
          )}
        </div>
      </Card>

      {/* Associates' Posts Card */}
      <Card className="p-4 bg-[#DCEAE0] dark:bg-card">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <img src="/nav/associates_a.png" alt="" className="text-lg dark:hidden" />
            <img src="/nav/associates_a_drk.png" alt="" className="hidden text-lg dark:block" />
          </div>
          <h3 className="font-semibold text-foreground">Associates&apos; Posts</h3>
        </div>
        <div className="space-y-3">
          {isLoadingAssociates ? (
            <div className="text-xs text-muted-foreground">Loading associates...</div>
          ) : associatesError ? (
            <div className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-2">{associatesError}</div>
          ) : associateCards.length === 0 ? (
            <div className="text-xs text-muted-foreground">No associate posts yet</div>
          ) : (
            associateCards.map((post) => (
              <div key={post.id} className="p-3 rounded-lg text-sm bg-[#DCEAE0]/80 dark:bg-muted space-y-1">
                <div className="flex items-center gap-2">
                  <Link href={post.authorUsername ? `/profile/${encodeURIComponent(post.authorUsername)}` : '#'} className="flex items-center gap-2 flex-1 min-w-0 hover:opacity-80 transition-opacity">
                    <Avatar userId={post.authorId} src={post.authorAvatar} name={post.authorName} size="sm" className="w-7 h-7 shrink-0" />
                    <p className="font-medium text-foreground truncate">{post.authorName}</p>
                  </Link>
                  {post.time ? <p className="text-muted-foreground text-xs shrink-0">{post.time}</p> : null}
                </div>
                <Link href={post.href} className="block hover:opacity-80 transition-opacity">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="uppercase tracking-wide text-[10px] text-[#30AD08]">
                      {post.type === 'primer' ? 'Primer' : post.type === 'draft' ? 'Draft' : 'Post'}
                    </span>
                    <span>Yay {post.yayCount}</span>
                    <span>|</span>
                    <span>Nay {post.nayCount}</span>
                  </div>
                  <p className="text-muted-foreground text-xs mt-0.5 line-clamp-2">
                    {post.type === 'primer' || post.type === 'draft' ? post.title : post.content}
                  </p>
                </Link>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Sponsored Card */}
      <Card className="p-4 bg-[#DCEAE0] dark:bg-card border-2 border-dashed border-primary/30">
        <h3 className="font-semibold text-foreground mb-3">Sponsored</h3>
        <div className="space-y-3">
          <div className="bg-[#DCEAE0]/80 rounded p-3 cursor-pointer hover:bg-[#DCEAE0] dark:bg-card/60 dark:hover:bg-card transition-colors">
            <p className="text-xs font-medium text-primary mb-1">Featured Ad</p>
            <p className="text-sm text-foreground line-clamp-2">
              Discover amazing comicbooks and collectables @ Angry Note Comics
            </p>
          </div>
          <div className="bg-[#DCEAE0]/80 rounded p-3 cursor-pointer hover:bg-[#DCEAE0] dark:bg-card/60 dark:hover:bg-card transition-colors">
            <p className="text-xs font-medium text-primary mb-1">Featured Ad</p>
            <p className="text-sm text-foreground line-clamp-2">
              Decentralized voting is the way to true democracy, Iswi-Linc is your first glimpse
            </p>
          </div>
        </div>
      </Card>
    </aside>
  );
}

export default RightSidebar;
