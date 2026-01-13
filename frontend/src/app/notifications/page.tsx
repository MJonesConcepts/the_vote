'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { clsx } from 'clsx';
import {
  Bell,
  ThumbsUp,
  MessageCircle,
  UserPlus,
  Vote,
  Sparkles,
  Check,
  Trash2,
  Settings,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

import { Card, Button, Avatar } from '@/components/ui';
import { notifications, type Notification } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

const notificationIcons: Record<string, any> = {
  YAY: ThumbsUp,
  COMMENT: MessageCircle,
  FOLLOW: UserPlus,
  VOTE: Vote,
  PRIMER_CONVERTED: Sparkles,
  PROPOSITION_ENDED: Vote,
  ASSOCIATE_REQUEST: UserPlus,
  ASSOCIATE_ACCEPTED: UserPlus,
  MENTION: MessageCircle,
};

const notificationColors: Record<string, string> = {
  YAY: 'text-yay bg-yay/20',
  COMMENT: 'text-blue-400 bg-blue-400/20',
  FOLLOW: 'text-primary bg-primary/20',
  VOTE: 'text-purple-400 bg-purple-400/20',
  PRIMER_CONVERTED: 'text-yay bg-yay/20',
  PROPOSITION_ENDED: 'text-primary bg-primary/20',
  ASSOCIATE_REQUEST: 'text-primary bg-primary/20',
  ASSOCIATE_ACCEPTED: 'text-primary bg-primary/20',
  MENTION: 'text-blue-400 bg-blue-400/20',
};

export default function NotificationsPage() {
  const { isAuthenticated } = useAuthStore();
  const [items, setItems] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const loadNotifications = async () => {
    try {
      setIsLoading(true);

      const res = await notifications.getFeed(1, 20);

      // ✅ PaginatedResponse<T> → data is the array
      const all = res.data ?? [];

      const unread = all.filter((n) => !n.isRead).length;
      setUnreadCount(unread);

      // ✅ Apply filter client-side
      const filtered = filter === 'unread' ? all.filter((n) => !n.isRead) : all;
      setItems(filtered);
    } catch (error) {
      console.error('Failed to load notifications:', error);
      setItems([]);
      setUnreadCount(0);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadNotifications();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, filter]);

  const handleMarkAsRead = async (id: string) => {
    try {
      await notifications.markAsRead(id);
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, isRead: true } : item))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Failed to mark as read:', error);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await notifications.markAllAsRead();
      setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch (error) {
      console.error('Failed to mark all as read:', error);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await notifications.delete(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (error) {
      console.error('Failed to delete notification:', error);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="h-full overflow-y-auto">
        <Card className="text-center py-12">
          <Bell className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground mb-4">Sign in to view your notifications</p>
          <Link href="/auth/login">
            <Button>Sign In</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center">
              <Bell className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-foreground">
                Notifications
              </h1>
              {unreadCount > 0 && (
                <p className="text-muted-foreground">
                  {unreadCount} unread notification{unreadCount !== 1 ? 's' : ''}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" onClick={handleMarkAllAsRead}>
                <Check className="w-4 h-4 mr-2" />
                Mark all read
              </Button>
            )}
            <Link href="/settings/notifications">
              <Button variant="ghost" size="sm">
                <Settings className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        </div>

        {/* Filter tabs */}
        <div className="flex gap-2">
          <button
            onClick={() => setFilter('all')}
            className={clsx(
              'px-4 py-2 rounded-xl font-medium transition-all',
              filter === 'all'
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            All
          </button>
          <button
            onClick={() => setFilter('unread')}
            className={clsx(
              'px-4 py-2 rounded-xl font-medium transition-all',
              filter === 'unread'
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Unread
            {unreadCount > 0 && (
              <span className="ml-2 px-2 py-0.5 bg-primary text-white text-xs rounded-full">
                {unreadCount}
              </span>
            )}
          </button>
        </div>

        {/* Notifications list */}
        <Card padding="none">
          {isLoading ? (
            <div className="p-4 space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex items-start gap-3 animate-pulse">
                  <div className="w-10 h-10 rounded-full bg-muted" />
                  <div className="flex-1">
                    <div className="h-4 w-3/4 bg-muted rounded mb-2" />
                    <div className="h-3 w-1/2 bg-muted rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center">
              <Bell className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">
                {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-dark-800">
              {items.map((notification) => {
                const Icon = notificationIcons[notification.type] || Bell;
                const colorClass =
                  notificationColors[notification.type] ||
                  'text-muted-foreground bg-muted';

      

                return (
                  <div
                    key={notification.id}
                    className={clsx(
                      'flex items-start gap-3 p-4 transition-all',
                      !notification.isRead && 'bg-primary/5'
                    )}
                  >
                    {/* Icon or Avatar */}
                    <div className="relative">
                      {notification.sender ? (
                        <Avatar
                          src={notification.sender.avatar}
                          name={notification.sender.displayName}
                          size="md"
                        />
                      ) : (
                        <div
                          className={clsx(
                            'w-10 h-10 rounded-full flex items-center justify-center',
                            colorClass
                          )}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                      )}
                      {notification.sender && (
                        <div
                          className={clsx(
                            'absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center',
                            colorClass
                          )}
                        >
                          <Icon className="w-3 h-3" />
                        </div>
                      )}
                    </div>

                    {/* Content (✅ click goes to details page) */}
                    <Link
                      href={`/notifications/${notification.id}`}
                      className="block flex-1"
                    >
                      <p className="text-foreground">
                        {notification.sender && (
                          <span className="font-semibold">
                            {notification.sender.displayName}{' '}
                          </span>
                        )}
                        {notification.body}
                      </p>
                      <p className="text-sm text-muted-foreground mt-1">
                        {(() => {
                          const d = notification.createdAt ? new Date(String(notification.createdAt)) : null;
                          if (!d || Number.isNaN(d.getTime())) return 'just now';
                          return formatDistanceToNow(d, { addSuffix: true });
                        })()}
                      </p>
                    </Link>

                    {/* Actions */}
                    <div className="flex items-center gap-1">
                      {!notification.isRead && (
                        <button
                          onClick={() => handleMarkAsRead(notification.id)}
                          className="p-2 text-muted-foreground hover:text-primary hover:bg-muted rounded-lg transition-all"
                          title="Mark as read"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(notification.id)}
                        className="p-2 text-muted-foreground hover:text-red-400 hover:bg-muted rounded-lg transition-all"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Unread indicator */}
                    {!notification.isRead && (
                      <div className="w-2 h-2 rounded-full bg-primary mt-2" />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

