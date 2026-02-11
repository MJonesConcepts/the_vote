'use client';

/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Card } from '@/components/ui';
import Link from 'next/link';
import { feed, notifications, type Notification, type FeedItem } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

export function RightSidebar() {
  const { isAuthenticated } = useAuthStore();
  const [memoNotifications, setMemoNotifications] = useState<Notification[]>([]);
  const [isLoadingMemos, setIsLoadingMemos] = useState(false);
  const [associateItems, setAssociateItems] = useState<FeedItem[]>([]);
  const [isLoadingAssociates, setIsLoadingAssociates] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      setMemoNotifications([]);
      return;
    }

    const load = async () => {
      try {
        setIsLoadingMemos(true);
        const res = await notifications.getFeed(1, 20);
        const all = Array.isArray(res.data) ? res.data : [];
        const memosOnly = all.filter((n) => String(n.type).toUpperCase() === 'MEMO');
        setMemoNotifications(memosOnly.slice(0, 3));
      } catch (error) {
        console.error('Failed to load memos:', error);
        setMemoNotifications([]);
      } finally {
        setIsLoadingMemos(false);
      }
    };

    load();
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setAssociateItems([]);
      return;
    }

    const loadAssociatesFeed = async () => {
      try {
        setIsLoadingAssociates(true);
        const res = await feed.getAssociates(3);
        const items = Array.isArray(res.data) ? res.data : [];
        setAssociateItems(items);
      } catch (error) {
        console.error("Failed to load associates' posts:", error);
        setAssociateItems([]);
      } finally {
        setIsLoadingAssociates(false);
      }
    };

    loadAssociatesFeed();
  }, [isAuthenticated]);

  const memoCards = useMemo(() => {
    return memoNotifications.map((notif) => {
      const sender = notif.sender || {};
      const from = sender.displayName || sender.username || 'Unknown';
      const text = notif.body || 'Sent a memo';
      const time = notif.createdAt
        ? formatDistanceToNow(new Date(notif.createdAt), { addSuffix: true })
        : '';
      return {
        id: notif.id,
        from,
        avatar_img: sender.avatar || '',
        text,
        time,
        unread: !notif.isRead,
        userId: sender.id,
      };
    });
  }, [memoNotifications]);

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
      const createdAt = data.createdAt || item.createdAt;
      const rawContent = typeof data.content === 'string' ? data.content : '';
      const cleanContent = stripUrlsFromContent(rawContent);
      return {
        id: String(data.id || item.id || ''),
        type: String(item.type || data.type || '').toLowerCase(),
        authorName: author.displayName || author.username || 'Unknown',
        authorAvatar: author.avatar || '',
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

  return (
    <aside className="hidden xl:flex xl:w-72 flex-shrink-0 h-full min-h-0 overflow-y-auto scrollbar-hide flex-col space-y-4">
      {/* Memos Card */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <img src="/nav/messaging_a.png" alt="" className="text-lg" />
          </div>
          <h3 className="font-semibold text-foreground">Memos</h3>
        </div>
        <div className="space-y-3">
          {isLoadingMemos ? (
            <div className="text-xs text-muted-foreground">Loading memos...</div>
          ) : memoCards.length === 0 ? (
            <div className="text-xs text-muted-foreground">No memos yet</div>
          ) : (
            memoCards.map((notif) => (
              <Link
                key={notif.id}
                href={notif.userId ? `/memos?user=${encodeURIComponent(notif.userId)}` : '/memos'}
                className={`block p-3 rounded-lg text-sm transition-colors ${
                  notif.unread
                    ? 'bg-primary/5 border-l-2 border-primary'
                    : 'bg-muted hover:bg-muted/80'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full overflow-hidden flex-shrink-0">
                    <img
                      src={notif.avatar_img}
                      alt={notif.from}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(notif.from)}&background=random`;
                      }}
                    />
                  </div>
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
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <img src="/nav/associates_a.png" alt="" className="text-lg" />
          </div>
          <h3 className="font-semibold text-foreground">Associates&apos; Posts</h3>
        </div>
        <div className="space-y-3">
          {isLoadingAssociates ? (
            <div className="text-xs text-muted-foreground">Loading associates...</div>
          ) : associateCards.length === 0 ? (
            <div className="text-xs text-muted-foreground">No associate posts yet</div>
          ) : (
            associateCards.map((post) => (
              <Link
                key={post.id}
                href={post.href}
                className="block p-3 rounded-lg text-sm transition-colors bg-muted hover:bg-muted/80"
              >
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full overflow-hidden flex-shrink-0">
                    <img
                      src={post.authorAvatar}
                      alt={post.authorName}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(post.authorName)}&background=random`;
                      }}
                    />
                  </div>
                  <p className="font-medium text-foreground flex-1 truncate">{post.authorName}</p>
                  {post.time ? <p className="text-muted-foreground text-xs">{post.time}</p> : null}
                </div>
                <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                  <span className="uppercase tracking-wide text-[10px] text-primary/80">
                    {post.type === 'primer' ? 'Primer' : post.type === 'draft' ? 'Draft' : 'Post'}
                  </span>
                  <span>Yay {post.yayCount}</span>
                  <span>|</span>
                  <span>Nay {post.nayCount}</span>
                </div>
                <p className="text-muted-foreground text-xs mt-1 line-clamp-2">
                  {post.type === 'primer' || post.type === 'draft' ? post.title : post.content}
                </p>
              </Link>
            ))
          )}
        </div>
      </Card>

      {/* Sponsored Card */}
      <Card className="p-4 bg-gradient-to-br from-primary/10 to-accent/10 border-2 border-dashed border-primary/30">
        <h3 className="font-semibold text-foreground mb-3">Sponsored</h3>
        <div className="space-y-3">
          <div className="bg-card/60 rounded p-3 cursor-pointer hover:bg-card transition-colors">
            <p className="text-xs font-medium text-primary mb-1">Featured Ad</p>
            <p className="text-sm text-foreground line-clamp-2">
              Discover amazing comicbooks and collectables @ Angry Note Comics
            </p>
          </div>
          <div className="bg-card/60 rounded p-3 cursor-pointer hover:bg-card transition-colors">
            <p className="text-xs font-medium text-primary mb-1">Featured Ad</p>
            <p className="text-sm text-foreground line-clamp-2">
              Decentralized voting is the way to true democracy, The Vote is your first glimpse
            </p>
          </div>
        </div>
      </Card>
    </aside>
  );
}

export default RightSidebar;
