'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
  RefreshCw,
  Megaphone,
  XCircle,
  ShieldCheck,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

import { Card, Button, Avatar } from '@/components/ui';
import ThemeToggleInline from '@/components/ui/ThemeToggleInline';
import { auth as authApi, notifications, adposts, type Notification } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { emitNotificationCountChange } from '@/lib/notificationEvents';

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
  AD_ACTIVATION_REQUEST: Megaphone,
  AD_APPROVED: Megaphone,
  AD_REJECTED: XCircle,
  LOGIN_APPROVAL: ShieldCheck,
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
  AD_ACTIVATION_REQUEST: 'text-primary bg-primary/20',
  AD_APPROVED: 'text-emerald-400 bg-emerald-400/20',
  AD_REJECTED: 'text-red-400 bg-red-400/20',
  LOGIN_APPROVAL: 'text-primary bg-primary/20',
};

export default function NotificationsPage() {
  const router = useRouter();
  const { isAuthenticated, user, clearLocalSession } = useAuthStore();
  const [items, setItems] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [time, setTime] = useState('');
  const [hideMobileTopStack, setHideMobileTopStack] = useState(false);
  const [adActing, setAdActing] = useState<string | null>(null); // notificationId being acted on
  const [adError, setAdError] = useState<string | null>(null);
  const [adActivated, setAdActivated] = useState<Set<string>>(new Set()); // adPostIds approved this session
  const [loginApprovalActing, setLoginApprovalActing] = useState<string | null>(null);

  const resolveSenderName = (sender?: Notification['sender']) =>
    sender?.role === 'SUPERUSER' ? "Clerk's Office" : sender?.displayName || 'User';

  const loadNotifications = async () => {
    try {
      setIsLoading(true);

      const res = await notifications.getFeed(1, 20);

      // ✅ PaginatedResponse<T> → data is the array
      const all = res.data ?? [];

      const unread = all.filter((n) => !n.isRead).length;
      setUnreadCount(unread);
      emitNotificationCountChange({ count: unread });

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
      const wasUnread = items.some((item) => item.id === id && !item.isRead);
      await notifications.markAsRead(id);
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, isRead: true } : item))
      );
      if (wasUnread) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
        emitNotificationCountChange({ delta: -1 });
      }
    } catch (error) {
      console.error('Failed to mark as read:', error);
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
    const onMobileScroll = (event: Event) => {
      const customEvent = event as CustomEvent<{ hideHeader?: boolean }>;
      setHideMobileTopStack(Boolean(customEvent.detail?.hideHeader));
    };
    window.addEventListener('feed-mobile-scroll', onMobileScroll as EventListener);
    return () => window.removeEventListener('feed-mobile-scroll', onMobileScroll as EventListener);
  }, []);

  const handleDelete = async (id: string) => {
    try {
      const deleted = items.find((item) => item.id === id);
      await notifications.delete(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      if (deleted && !deleted.isRead) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
        emitNotificationCountChange({ delta: -1 });
      }
    } catch (error) {
      console.error('Failed to delete notification:', error);
    }
  };


  const handleLoginApprovalDecision = async (notificationId: string, challengeId: string, action: 'approve' | 'reject') => {
    try {
      setLoginApprovalActing(notificationId);
      setAdError(null);
      if (action === 'approve') {
        await authApi.approveLoginApproval(challengeId);
        clearLocalSession();
        router.push('/auth/login');
        return;
      } else {
        await authApi.rejectLoginApproval(challengeId);
      }
      await notifications.markAsRead(notificationId).catch(() => {});
      await loadNotifications();
    } catch (error: any) {
      setAdError(error?.message || 'Failed to update sign-in approval');
    } finally {
      setLoginApprovalActing(null);
    }
  };
  const handleAdDecision = async (notificationId: string, adPostId: string, action: 'approve' | 'reject') => {
    try {
      setAdActing(notificationId);
      setAdError(null);
      if (action === 'approve') {
        await adposts.approve(adPostId);
        setAdActivated((prev) => new Set(prev).add(adPostId));
      } else {
        await adposts.reject(adPostId);
      }
      await loadNotifications();
    } catch (error: any) {
      setAdError(error?.message || 'Failed to update ad status');
    } finally {
      setAdActing(null);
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
    <div className="flex flex-col h-full min-h-0">
      <div
        className={`overflow-hidden transition-all duration-300 ease-out ${
          hideMobileTopStack
            ? 'max-h-0 opacity-0 -translate-y-2 pointer-events-none md:max-h-[220px] md:opacity-100 md:translate-y-0 md:pointer-events-auto'
            : 'max-h-[220px] opacity-100 translate-y-0'
        }`}
      >
      {/* Header (fixed) - Mobile */}
      <div className="md:hidden bg-card h-14 border border-border rounded-lg mb-3 px-3 flex-shrink-0">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center h-full gap-2">
          <div className="min-w-0">
            <span className="font-medium text-xs text-[#30AD08]">Location:</span>
            <p className="font-medium text-foreground text-xs truncate">
              {user?.location || 'Unknown location'} ({time})
            </p>
          </div>
          <div className="flex items-center justify-center">
            <img src="/nav/notifications_a.png" alt="" className="w-8 text-primary translate-x-full dark:hidden" />
            <img src="/nav/notifications_a_drk.png" alt="" className="hidden w-8 text-primary translate-x-full dark:block" />
          </div>
          <div className="justify-self-end">
            <button
              onClick={loadNotifications}
              disabled={isLoading}
              className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
              title="Refresh"
            >
              <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Header (fixed) - Desktop */}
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
              <img src="/nav/notifications_a.png" alt="" className="w-9 text-primary dark:hidden" />
              <img src="/nav/notifications_a_drk.png" alt="" className="hidden w-9 text-primary dark:block" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-[#3C6F4D]">Notifications</h1>
            </div>
          </div>

          <ThemeToggleInline className="shrink-0 text-center md:text-left hidden md:block" />
        </div>

        {/* Refresh (matches Explore behavior) */}
        <button
          onClick={loadNotifications}
          disabled={isLoading}
          className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
          title="Refresh"
        >
          <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Filter tabs (fixed) */}
      <div className="flex gap-2 flex-shrink-0 mb-3">
        <button
          onClick={() => setFilter('all')}
          className={clsx(
            'px-4 py-2 rounded-xl font-medium transition-all',
            filter === 'all' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          All
        </button>

        <button
          onClick={() => setFilter('unread')}
          className={clsx(
            'px-4 py-2 rounded-xl font-medium transition-all',
            filter === 'unread' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          Unread
          {unreadCount > 0 && (
            <span className="ml-2 px-2 py-0.5 bg-red-600 text-white text-xs rounded-full">
              {unreadCount}
            </span>
          )}
        </button>
      </div>
      </div>

      {/* Scrollable content ONLY */}
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide pr-2">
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
                  notificationColors[notification.type] || 'text-muted-foreground bg-muted';

                return (
                  <div
                    key={notification.id}
                    className={clsx(
                      'flex items-start gap-3 p-4 transition-all',
                      !notification.isRead && 'bg-red-600/5'
                    )}
                  >
                    {/* Icon or Avatar */}
                    <div className="relative">
                      {notification.sender ? (
                        <Avatar
                          userId={notification.sender.id ?? null}
                          src={notification.sender.avatar}
                          name={resolveSenderName(notification.sender)}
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
                    <div className="flex-1 min-w-0">
                      <Link href={`/notifications/${notification.id}`} className="block">
                        <p className="text-foreground">
                          {notification.sender && (
                            <span className="font-semibold">{resolveSenderName(notification.sender)} </span>
                          )}
                          {notification.body}
                        </p>
                        <p className="text-sm text-muted-foreground mt-1">
                          {(() => {
                            const d = notification.createdAt
                              ? new Date(String(notification.createdAt))
                              : null;
                            if (!d || Number.isNaN(d.getTime())) return 'just now';
                            return formatDistanceToNow(d, { addSuffix: true });
                          })()}
                        </p>
                      </Link>

                      {notification.type === 'LOGIN_APPROVAL' && notification.data?.challengeId && (() => {
                        const challengeId = String(notification.data.challengeId);
                        return (
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <span className="text-xs rounded-full px-2 py-1 bg-yellow-500/10 text-yellow-500 font-semibold">
                              Pending
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              isLoading={loginApprovalActing === notification.id}
                              disabled={!!loginApprovalActing}
                              onClick={() => handleLoginApprovalDecision(notification.id, challengeId, 'approve')}
                            >
                              Permit new sign-in
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              isLoading={loginApprovalActing === notification.id}
                              disabled={!!loginApprovalActing}
                              onClick={() => handleLoginApprovalDecision(notification.id, challengeId, 'reject')}
                            >
                              Reject
                            </Button>
                            {adError && loginApprovalActing === null ? (
                              <span className="text-xs text-red-400">{adError}</span>
                            ) : null}
                          </div>
                        );
                      })()}
                      {notification.type === 'AD_ACTIVATION_REQUEST' && notification.data?.adPostId && (() => {
                        const adPostId = notification.data.adPostId as string;
                        const isActivated = adActivated.has(adPostId);
                        return (
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            {isActivated ? (
                              <span className="text-xs rounded-full px-2 py-1 bg-emerald-500/10 text-emerald-500 font-semibold">
                                Active
                              </span>
                            ) : (
                              <>
                                <span className="text-xs rounded-full px-2 py-1 bg-yellow-500/10 text-yellow-500 font-semibold">
                                  Pending
                                </span>
                                <Button
                                  type="button"
                                  size="sm"
                                  isLoading={adActing === notification.id}
                                  disabled={!!adActing}
                                  onClick={() => handleAdDecision(notification.id, adPostId, 'approve')}
                                >
                                  Activate
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  isLoading={adActing === notification.id}
                                  disabled={!!adActing}
                                  onClick={() => handleAdDecision(notification.id, adPostId, 'reject')}
                                >
                                  Reject
                                </Button>
                                {adError && adActing === null && (
                                  <span className="text-xs text-red-400">{adError}</span>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })()}
                    </div>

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
                    {!notification.isRead && <div className="w-2 h-2 rounded-full bg-red-600 mt-2" />}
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
