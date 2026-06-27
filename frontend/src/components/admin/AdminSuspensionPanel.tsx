'use client';

import { useMemo, useState } from 'react';
import { ShieldAlert } from 'lucide-react';

import { Button, Card, Input } from '@/components/ui';
import { adminSuspensionReasons, adminUsers, type AdminSuspensionReasonKey } from '@/lib/api';

export function AdminSuspensionPanel() {
  const [identifier, setIdentifier] = useState('');
  const [reasonKey, setReasonKey] = useState<AdminSuspensionReasonKey>('INAPPROPRIATE_LANGUAGE');
  const [otherReason, setOtherReason] = useState('');
  const [clerkNote, setClerkNote] = useState('');
  const [confirmEmailFirst, setConfirmEmailFirst] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const selectedReason = useMemo(
    () => adminSuspensionReasons.find((reason) => reason.key === reasonKey) ?? adminSuspensionReasons[0],
    [reasonKey]
  );

  const suspend = async () => {
    const value = identifier.trim();
    if (!value) {
      setError('Enter an email, username, or user ID.');
      return;
    }
    if (reasonKey === 'OTHER' && !otherReason.trim()) {
      setError('Enter an Other explanation before suspending.');
      return;
    }
    if (!confirmEmailFirst) {
      setError('Confirm that the explanation email must be sent before suspension.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');
    try {
      const result = await adminUsers.suspend(value, { reasonKey, otherReason, clerkNote });
      setMessage(`Email sent and @${result.data.user.username} was suspended for ${result.data.reasonLabel}.`);
      setIdentifier('');
      setClerkNote('');
      setOtherReason('');
      setConfirmEmailFirst(false);
      setReasonKey('INAPPROPRIATE_LANGUAGE');
    } catch (err: any) {
      setError(err?.message || 'Unable to suspend this user.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="h-full">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Suspend Profile</h2>
          <p className="mt-1 text-sm text-muted-foreground">Send an explanation email, revoke active sessions, and lock the profile.</p>
        </div>
        <ShieldAlert className="h-5 w-5 text-red-500" />
      </div>

      {message ? <p className="mt-4 rounded-lg bg-[#DBFFE7] p-3 text-sm text-[#309113]">{message}</p> : null}
      {error ? <p className="mt-4 rounded-lg bg-red-100 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">{error}</p> : null}

      <div className="mt-5 space-y-4">
        <Input value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder="Email, username, or user ID" />

        <div className="rounded-xl border border-border bg-muted/10 p-4">
          <div className="text-sm font-medium text-foreground">Suspension reason</div>
          <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
            {adminSuspensionReasons.map((reason) => (
              <label key={reason.key} className="flex items-start gap-2 rounded-lg bg-card px-3 py-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={reasonKey === reason.key}
                  onChange={() => setReasonKey(reason.key)}
                  className="mt-0.5 h-4 w-4"
                />
                <span>{reason.label}</span>
              </label>
            ))}
          </div>
          {reasonKey === 'OTHER' ? (
            <div className="mt-3">
              <Input value={otherReason} onChange={(event) => setOtherReason(event.target.value)} placeholder="Other reason to include in the email" />
            </div>
          ) : null}
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-foreground">Clerk note</label>
          <textarea
            value={clerkNote}
            onChange={(event) => setClerkNote(event.target.value)}
            rows={4}
            className="w-full rounded-xl border border-border bg-input px-4 py-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/40"
            placeholder="Optional case detail to include in the suspension email."
          />
        </div>

        <div className="rounded-xl border border-amber-400/40 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/20 dark:text-amber-100">
          <div className="font-medium">Email template selected</div>
          <p className="mt-1">{selectedReason.label}</p>
          <p className="mt-2 text-xs opacity-80">The backend sends the explanation email before saving the suspension record.</p>
        </div>

        <label className="flex items-start gap-2 rounded-lg bg-muted/30 px-3 py-2 text-sm text-foreground">
          <input type="checkbox" checked={confirmEmailFirst} onChange={(event) => setConfirmEmailFirst(event.target.checked)} className="mt-0.5 h-4 w-4" />
          <span>I confirm the user must receive the explanation email before suspension.</span>
        </label>

        <div className="flex justify-end">
          <Button type="button" variant="danger" onClick={suspend} isLoading={loading}>Send email and suspend</Button>
        </div>
      </div>
    </Card>
  );
}