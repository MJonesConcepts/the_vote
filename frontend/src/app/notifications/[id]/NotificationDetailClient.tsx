'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card, Button, Avatar } from '@/components/ui';
import { notifications, users, type Notification } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

export default function NotificationDetailClient() {
  const params = useParams();
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();

  const id = params.id as string;

  if (!id) {
    router.push('/notifications');
    return null;
  }

  const [item, setItem] = useState<Notification | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isActing, setIsActing] = useState(false);
  const [error, setError] = useState('');

  const resolveSenderName = (sender?: Notification['sender']) =>
    sender?.role === 'SUPERUSER' ? "Clerk's Office" : sender?.displayName || 'User';

  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/auth/login');
      return;
    }

    const load = async () => {
      try {
        setIsLoading(true);
        setError('');

        const res = await notifications.getById(id);
        setItem(res.data);

        // Mark read when opened (safe even if already read)
        await notifications.markAsRead(id).catch(() => {});
      } catch (e: any) {
        setError(e?.message || 'Failed to load notification');
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [id, isAuthenticated, router]);

  const requestId = item?.data?.requestId;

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
    } catch (e: any) {
      setError(e?.message || 'Failed to accept request');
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
    } catch (e: any) {
      setError(e?.message || 'Failed to reject request');
    } finally {
      setIsActing(false);
    }
  };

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
