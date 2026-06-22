'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card, Button, Avatar } from '@/components/ui';
import { auth as authApi, notifications, users, adposts, type Notification } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { emitNotificationCountChange } from '@/lib/notificationEvents';

export default function NotificationDetailClient() {
  const params = useParams();
  const router = useRouter();
  const { isAuthenticated, clearLocalSession } = useAuthStore();

  const id = (params.id as string | undefined) ?? '';

  const [item, setItem] = useState<Notification | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isActing, setIsActing] = useState(false);
  const [error, setError] = useState('');

  const resolveSenderName = useCallback(
    (sender?: Notification['sender']) =>
      sender?.role === 'SUPERUSER' ? "Clerk's Office" : sender?.displayName || 'User',
    []
  );

  const targetLinks = useMemo(() => {
    if (!item) return [];
    const links: Array<{ href: string; label: string }> = [];
    const data = item.data ?? {};
    const seen = new Set<string>();

    const pushLink = (href: string, label: string) => {
      if (seen.has(href)) return;
      seen.add(href);
      links.push({ href, label });
    };

    if (data.postId) {
      pushLink(`/posts/${encodeURIComponent(String(data.postId))}`, 'View post');
    }
    if (data.primerId) {
      pushLink(`/primers/${encodeURIComponent(String(data.primerId))}`, 'View primer');
    }
    if (data.draftId) {
      pushLink(`/drafts/${encodeURIComponent(String(data.draftId))}`, 'View draft');
    }
    if (data.propositionId) {
      pushLink(
        `/propositions/${encodeURIComponent(String(data.propositionId))}`,
        'View proposition'
      );
    }
    if (data.adPostId) {
      pushLink(`/adposts/${encodeURIComponent(String(data.adPostId))}`, 'View ad post');
    }
    if (data.videoId) {
      pushLink(`/the-floor/watch/${encodeURIComponent(String(data.videoId))}`, 'Watch video');
    }
    if (data.groupId) {
      pushLink('/memos', 'Open memos');
    }
    if (data.conversationId) {
      pushLink('/memos', 'Open memos');
    }
    if (item.sender?.username) {
      pushLink(
        `/profile/${encodeURIComponent(item.sender.username)}`,
        `View ${resolveSenderName(item.sender)}`
      );
    }

    return links;
  }, [item, resolveSenderName]);

  useEffect(() => {
    if (!id) {
      router.push('/notifications');
      return;
    }
    if (!isAuthenticated) {
      router.push('/auth/login');
      return;
    }

    const load = async () => {
      try {
        setIsLoading(true);
        setError('');

        const res = await notifications.getById(id);
        setItem({ ...res.data, isRead: true });

        // Mark read when opened (safe even if already read)
        if (!res.data?.isRead) {
          emitNotificationCountChange({ delta: -1 });
        }
        await notifications.markAsRead(id).catch(() => {});
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'Failed to load notification');
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [id, isAuthenticated, router]);

  const requestId = item?.data?.requestId;
  const adPostId = item?.data?.adPostId;
  const loginApprovalChallengeId = item?.data?.challengeId;


  const handleLoginApproval = async (action: 'approve' | 'reject') => {
    if (!loginApprovalChallengeId) {
      setError('This sign-in approval is missing its challenge id.');
      return;
    }
    try {
      setIsActing(true);
      setError('');
      if (action === 'approve') {
        await authApi.approveLoginApproval(String(loginApprovalChallengeId));
        clearLocalSession();
        router.push('/auth/login');
        return;
      } else {
        await authApi.rejectLoginApproval(String(loginApprovalChallengeId));
      }
      await notifications.markAsRead(id).catch(() => {});
      router.push('/notifications');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update sign-in approval');
    } finally {
      setIsActing(false);
    }
  };
  const handleAdApprove = async () => {
    if (!adPostId) return;
    try {
      setIsActing(true);
      setError('');
      await adposts.approve(String(adPostId));
      router.push('/notifications');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to approve ad');
    } finally {
      setIsActing(false);
    }
  };

  const handleAdReject = async () => {
    if (!adPostId) return;
    try {
      setIsActing(true);
      setError('');
      await adposts.reject(String(adPostId));
      router.push('/notifications');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to reject ad');
    } finally {
      setIsActing(false);
    }
  };

  const handleAccept = async () => {
    if (!requestId) {
      setError('This associate request is missing requestId from the backend.');
      return;
    }
    try {
      setIsActing(true);
      setError('');
      await users.acceptAssociate(String(requestId));
      router.push('/notifications');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to accept request');
    } finally {
      setIsActing(false);
    }
  };

  const handleReject = async () => {
    if (!requestId) {
      setError('This associate request is missing requestId from the backend.');
      return;
    }
    try {
      setIsActing(true);
      setError('');
      await users.rejectAssociate(String(requestId));
      router.push('/notifications');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to reject request');
    } finally {
      setIsActing(false);
    }
  };

  if (!id) {
    return null;
  }

  if (isLoading) {
    return (
      <div className="h-full overflow-y-auto">
        <Card className="p-6 animate-pulse">
          <div className="h-4 w-1/2 bg-muted rounded mb-3" />
          <div className="h-3 w-3/4 bg-muted rounded" />
        </Card>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="h-full overflow-y-auto">
        <Card className="p-6">
          <p className="text-muted-foreground">Notification not found.</p>
          <div className="mt-4">
            <Link href="/notifications">
              <Button variant="secondary">Back</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-2xl mx-auto">
        <Card className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
              {error}
            </div>
          )}

          <div className="flex items-start gap-3">
            {item.sender ? (
              <Avatar
                userId={item.sender.id ?? null}
                src={item.sender.avatar}
                name={resolveSenderName(item.sender)}
                size="md"
              />
            ) : null}

            <div className="flex-1">
              <h1 className="text-xl font-semibold text-foreground">
                {item.title || 'Notification'}
              </h1>
              <p className="text-muted-foreground mt-1">{item.body || ''}</p>
            </div>
          </div>

          {targetLinks.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {targetLinks.map((link) => (
                <Link key={link.href} href={link.href}>
                  <Button variant="secondary">{link.label}</Button>
                </Link>
              ))}
            </div>
          )}


          {item.type === 'LOGIN_APPROVAL' && loginApprovalChallengeId && (
            <div className="flex gap-3">
              <Button onClick={() => handleLoginApproval('approve')} isLoading={isActing} className="flex-1">
                Permit New Sign-In
              </Button>
              <Button
                onClick={() => handleLoginApproval('reject')}
                isLoading={isActing}
                variant="secondary"
                className="flex-1"
              >
                Reject
              </Button>
            </div>
          )}
          {item.type === 'ASSOCIATE_REQUEST' && (
            <div className="flex gap-3">
              <Button onClick={handleAccept} isLoading={isActing} className="flex-1">
                Accept
              </Button>
              <Button
                onClick={handleReject}
                isLoading={isActing}
                variant="secondary"
                className="flex-1"
              >
                Reject
              </Button>
            </div>
          )}

          {item.type === 'AD_ACTIVATION_REQUEST' && adPostId && (
            <div className="flex gap-3">
              <Button onClick={handleAdApprove} isLoading={isActing} className="flex-1">
                Approve Ad
              </Button>
              <Button
                onClick={handleAdReject}
                isLoading={isActing}
                variant="danger"
                className="flex-1"
              >
                Reject Ad
              </Button>
            </div>
          )}

          <div className="pt-2">
            <Link href="/notifications">
              <Button variant="ghost">Back to notifications</Button>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
