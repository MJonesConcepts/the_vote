'use client';

import { useState } from 'react';
import { clsx } from 'clsx';
import { Trash2 } from 'lucide-react';

import { Button, Card, Input } from '@/components/ui';
import { adminUsers, type AdminUserDeleteReadiness } from '@/lib/api';

export function AdminUserResetPanel() {
  const [identifier, setIdentifier] = useState('');
  const [readiness, setReadiness] = useState<AdminUserDeleteReadiness | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const checkReadiness = async () => {
    const value = identifier.trim();
    if (!value) {
      setError('Enter an email, username, or user ID.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');
    try {
      const result = await adminUsers.deleteReadiness(value);
      setReadiness(result.data);
    } catch (err: any) {
      setReadiness(null);
      setError(err?.message || 'Unable to check user reset readiness.');
    } finally {
      setLoading(false);
    }
  };

  const deleteReusableTestUser = async () => {
    const value = identifier.trim();
    if (!value) return;
    if (!readiness?.canDelete) {
      setError('This user cannot be reset/deleted.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');
    try {
      const result = await adminUsers.deleteReusableTestUser(value);
      setReadiness(null);
      setIdentifier('');
      setMessage(`${result.data.reusableEmail} (@${result.data.reusableUsername}) was deleted and can be used for a fresh signup test.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to reset/delete this user.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="h-full">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">User Reset</h2>
          <p className="mt-1 text-sm text-muted-foreground">Delete disposable test users with no interactions so signup can be tested again.</p>
        </div>
        <Trash2 className="h-5 w-5 text-muted-foreground" />
      </div>

      {message ? <p className="mt-4 rounded-lg bg-[#DBFFE7] p-3 text-sm text-[#309113]">{message}</p> : null}
      {error ? <p className="mt-4 rounded-lg bg-red-100 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">{error}</p> : null}

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <Input
          value={identifier}
          onChange={(event) => {
            setIdentifier(event.target.value);
            setReadiness(null);
          }}
          placeholder="Email, username, or user ID"
        />
        <Button type="button" variant="secondary" onClick={checkReadiness} isLoading={loading}>Check</Button>
      </div>

      {readiness ? (
        <div className="mt-4 rounded-xl border border-border bg-muted/20 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="font-medium text-foreground">@{readiness.user.username}</div>
              <div className="text-sm text-muted-foreground">{readiness.user.email}</div>
            </div>
            <span className={clsx('w-fit rounded-full px-2.5 py-1 text-xs font-semibold', readiness.canDelete ? 'bg-[#DBFFE7] text-[#309113]' : 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-200')}>
              {readiness.canDelete ? 'Ready to delete' : 'Blocked'}
            </span>
          </div>

          {readiness.blockers.length ? (
            <div className="mt-4">
              <div className="text-sm font-medium text-foreground">Blocking interactions</div>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                {readiness.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}
              </ul>
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">This removes profile, auth, notification, verification, ZKID, membership, and social graph data.</p>
          )}

          <div className="mt-4 flex justify-end">
            <Button type="button" variant="danger" disabled={!readiness.canDelete} isLoading={loading} onClick={deleteReusableTestUser}>Delete test user</Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}