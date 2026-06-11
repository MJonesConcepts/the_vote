'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Users, UserPlus, RefreshCw } from 'lucide-react';
import { useUnreadNotifications } from '@/hooks/useUnreadNotifications';

import { Card, Button, Avatar } from '@/components/ui';
import ThemeToggleInline from '@/components/ui/ThemeToggleInline';
import { users, type User } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { showToast } from '@/lib/toast';

export default function AssociatesPage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();
  const unreadCount = useUnreadNotifications();

  const [associates, setAssociates] = useState<User[]>([]);
  const [suggestedAll, setSuggestedAll] = useState<User[]>([]);
  const [isLoadingAssociates, setIsLoadingAssociates] = useState(false);
  const [isLoadingSuggested, setIsLoadingSuggested] = useState(false);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [sentRequestIds, setSentRequestIds] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<'current' | 'suggested'>('current');
  const [time, setTime] = useState('');
  const [hideMobileTopStack, setHideMobileTopStack] = useState(false);

  const getUserId = (u: any) => String(u?.id ?? u?._id ?? '');
  const getUsername = (u: any) => String(u?.username ?? u?.id ?? u?._id ?? '');
  const associateIds = useMemo(
    () => new Set(associates.map((u) => getUserId(u)).filter((id) => id)),
    [associates]
  );

  const suggested = useMemo(() => {
    const currentId = getUserId(user);
    return suggestedAll.filter((u) => {
      const id = getUserId(u);
      if (!id) return false;
      if (currentId && id === currentId) return false;
      return !associateIds.has(id);
    });
  }, [suggestedAll, associateIds, user]);

  const loadAssociates = useCallback(async () => {
    if (!isAuthenticated || !user?.id) return;
    try {
      setIsLoadingAssociates(true);
      const response = await users.getAssociates(user.id, 1, 200);
      setAssociates(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.error('Failed to load associates:', error);
      setAssociates([]);
    } finally {
      setIsLoadingAssociates(false);
    }
  }, [isAuthenticated, user?.id]);

  const loadSuggested = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setIsLoadingSuggested(true);
      const response = await users.getSuggested(24);
      const list = Array.isArray(response.data) ? response.data : [];
      if (list.length > 0) {
        setSuggestedAll(list);
        return;
      }

      // Fallback: pull general users list when suggestions are empty
      try {
        const fallback = await users.search('a', 1, 24);
        setSuggestedAll(Array.isArray(fallback.data) ? fallback.data : []);
      } catch (fallbackError) {
        console.error('Suggested fallback failed:', fallbackError);
        setSuggestedAll([]);
      }
    } catch (error) {
      console.error('Failed to load suggested associates:', error);
      setSuggestedAll([]);
    } finally {
      setIsLoadingSuggested(false);
    }
  }, [isAuthenticated]);

  const handleRefresh = async () => {
    await Promise.all([loadAssociates(), loadSuggested()]);
  };

  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    loadAssociates();
    loadSuggested();
    users.getSentAssociateRequests()
      .then(res => {
        const rows = Array.isArray(res.data) ? res.data : [];
        setSentRequestIds(new Set(rows.map((r: any) => String(r.user?.id ?? ''))));
      })
      .catch(() => {});
  }, [isAuthenticated, user?.id, loadAssociates, loadSuggested]);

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

  const handleAssociate = async (targetId: string) => {
    if (!isAuthenticated) {
      showToast('Please login to associate');
      router.push('/auth/login');
      return;
    }

    try {
      setPendingUserId(targetId);
      await users.sendAssociateRequest(targetId);
      showToast('Associate request sent');
      setSentRequestIds(prev => new Set([...Array.from(prev), targetId]));
    } catch (error) {
      console.error('Failed to send associate request:', error);
      showToast('Unable to send associate request');
    } finally {
      setPendingUserId(null);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="h-full overflow-y-auto scrollbar-hide">
        <Card className="p-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <Users className="h-6 w-6 text-primary" />
          </div>
          <h1 className="text-xl font-semibold text-[#3C6F4D] mb-2">Associates</h1>
          <p className="text-muted-foreground mb-4">Login to view your associates.</p>
          <Button onClick={() => router.push('/auth/login')}>Login</Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <div
        className={`flex-shrink-0 overflow-hidden transition-all duration-300 ease-out ${
          hideMobileTopStack
            ? 'max-h-0 opacity-0 -translate-y-2 pointer-events-none md:max-h-[320px] md:opacity-100 md:translate-y-0 md:pointer-events-auto'
            : 'max-h-[320px] opacity-100 translate-y-0'
        }`}
      >
      <div className="md:hidden bg-card h-14 border border-border rounded-lg mb-1 px-3 flex-shrink-0">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center h-full gap-2">
          <div className="min-w-0">
            <span className="font-medium text-xs text-[#30AD08]">Location:</span>
            <p className="font-medium text-foreground text-xs truncate">
              {user?.location || 'Unknown location'} ({time})
            </p>
          </div>
          <div className="flex items-center justify-center">
            <img src="/nav/associates_a.png" alt="" className="w-8 text-primary translate-x-full dark:hidden" />
            <img src="/nav/associates_a_drk.png" alt="" className="hidden w-8 text-primary translate-x-full dark:block" />
          </div>
          <div className="justify-self-end">
            <button
              onClick={handleRefresh}
              disabled={isLoadingAssociates || isLoadingSuggested}
              className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
              title="Refresh"
            >
              <RefreshCw
                className={`w-5 h-5 ${
                  isLoadingAssociates || isLoadingSuggested ? 'animate-spin' : ''
                }`}
              />
            </button>
          </div>
        </div>
      </div>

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
              <img src="/nav/associates_a.png" alt="" className="w-9 text-primary dark:hidden" />
              <img src="/nav/associates_a_drk.png" alt="" className="hidden w-9 text-primary dark:block" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-[#3C6F4D]">Associates</h1>
            </div>
          </div>

          <Link href="/notifications" className="relative hidden md:flex shrink-0 p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all">
            <img src="/nav/notifications_i.png" alt="Notifications" className="w-5 h-5 dark:hidden" />
            <img src="/nav/notifications_iw.png" alt="Notifications" className="w-5 h-5 hidden dark:block" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] leading-4 font-semibold text-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Link>
          <ThemeToggleInline className="shrink-0 text-center md:text-left hidden md:block" />
        </div>

        <button
          onClick={handleRefresh}
          disabled={isLoadingAssociates || isLoadingSuggested}
          className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
          title="Refresh"
        >
          <RefreshCw
            className={`w-5 h-5 ${
              isLoadingAssociates || isLoadingSuggested ? 'animate-spin' : ''
            }`}
          />
        </button>
      </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-y-auto scrollbar-hide">
        <div className="hidden md:block">
          <p className="text-muted-foreground">
            Keep up with your current associates and discover new people.
          </p>
        </div>

        <div className="grid w-full grid-cols-2 rounded-xl border border-border/70 bg-muted p-1">
          <button
            type="button"
            onClick={() => setActiveTab('current')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === 'current'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Current
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('suggested')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === 'suggested'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Suggested
          </button>
        </div>

        {activeTab === 'current' ? (
          <div className="space-y-3">
            {isLoadingAssociates ? (
              <Card className="p-4 animate-pulse">
                <div className="h-6 w-40 bg-muted rounded" />
              </Card>
            ) : associates.length === 0 ? (
              <Card className="p-6 text-center text-muted-foreground">No associates yet.</Card>
            ) : (
              associates.map((associate) => (
                <Card key={getUserId(associate)} className="p-4">
                  <Link href={`/profile/${encodeURIComponent(getUsername(associate))}`}>
                    <div className="flex items-center gap-3">
                      <Avatar userId={getUserId(associate)} src={associate.avatar} name={associate.displayName} />
                      <div className="flex-1">
                        <p className="font-medium text-foreground">{associate.displayName}</p>
                        <p className="text-sm text-muted-foreground">@{associate.username}</p>
                      </div>
                      <span className="text-xs text-muted-foreground">View</span>
                    </div>
                  </Link>
                </Card>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {isLoadingSuggested ? (
              <Card className="p-4 animate-pulse">
                <div className="h-6 w-40 bg-muted rounded" />
              </Card>
            ) : suggested.length === 0 ? (
              <Card className="p-6 text-center text-muted-foreground">
                No suggestions right now.
              </Card>
            ) : (
              suggested.map((suggestion) => {
                const suggestionId = getUserId(suggestion);
                const isAssociate = associateIds.has(suggestionId);
                const isSent = sentRequestIds.has(suggestionId);
                const isSending = pendingUserId === suggestionId;
                return (
                  <Card key={suggestionId} className="p-4">
                    <div className="flex items-center gap-3">
                      <Avatar userId={suggestionId} src={suggestion.avatar} name={suggestion.displayName} />
                      <div className="flex-1">
                        <Link href={`/profile/${encodeURIComponent(getUsername(suggestion))}`}>
                          <p className="font-medium text-foreground">{suggestion.displayName}</p>
                        </Link>
                        <p className="text-sm text-muted-foreground">@{suggestion.username}</p>
                      </div>
                      <Button
                        size="sm"
                        variant={isAssociate ? 'secondary' : isSent ? 'outline' : 'primary'}
                        disabled={isAssociate || isSent || isSending}
                        onClick={() => !isAssociate && !isSent && handleAssociate(suggestionId)}
                      >
                        <UserPlus className="h-4 w-4 mr-1" />
                        {isAssociate ? 'Associated' : isSent ? 'Pending' : isSending ? 'Sending…' : 'Associate'}
                      </Button>
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
