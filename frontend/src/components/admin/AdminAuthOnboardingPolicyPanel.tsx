'use client';

import { useEffect, useState } from 'react';
import { Fingerprint, ShieldCheck } from 'lucide-react';

import { Button, Card } from '@/components/ui';
import {
  adminAuthOnboardingPolicy,
  type AuthOnboardingMode,
  type AuthOnboardingPolicy,
} from '@/lib/api';

const MODES: { value: AuthOnboardingMode; label: string; description: string }[] = [
  {
    value: 'LEGACY_EMAIL',
    label: 'Legacy email',
    description: 'Email-verified users can sign in and interact without identity review or ZKID.',
  },
  {
    value: 'IDENTITY_REVIEW',
    label: 'Identity review',
    description: 'Users need email verification and clerk-approved identity review before interacting.',
  },
  {
    value: 'IDENTITY_REVIEW_ZKID',
    label: 'Identity + ZKID',
    description: 'Users need clerk-approved identity review plus biometric ZKID setup.',
  },
];

function toLocalInputValue(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function fromLocalInputValue(value: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function AdminAuthOnboardingPolicyPanel() {
  const [policy, setPolicy] = useState<AuthOnboardingPolicy | null>(null);
  const [mode, setMode] = useState<AuthOnboardingMode>('LEGACY_EMAIL');
  const [grandfather, setGrandfather] = useState(false);
  const [legacyBefore, setLegacyBefore] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await adminAuthOnboardingPolicy.get();
      const next = response.data;
      setPolicy(next);
      setMode(next.mode);
      setGrandfather(next.grandfatherExistingAuthorizedUsers);
      setLegacyBefore(toLocalInputValue(next.legacyAuthorizedBefore));
    } catch (err: any) {
      setError(err?.message || 'Unable to load auth policy.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const save = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const response = await adminAuthOnboardingPolicy.update({
        mode,
        grandfatherExistingAuthorizedUsers: grandfather,
        legacyAuthorizedBefore: grandfather ? fromLocalInputValue(legacyBefore) : null,
      });
      const next = response.data;
      setPolicy(next);
      setMode(next.mode);
      setGrandfather(next.grandfatherExistingAuthorizedUsers);
      setLegacyBefore(toLocalInputValue(next.legacyAuthorizedBefore));
      setMessage('Auth onboarding policy updated.');
    } catch (err: any) {
      setError(err?.message || 'Unable to update auth policy.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-semibold text-foreground">Auth Onboarding</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Production-safe sign-in and verification mode.</p>
        </div>
        <Button type="button" size="sm" variant="secondary" onClick={load} isLoading={loading}>
          Refresh
        </Button>
      </div>

      <div className="grid gap-2">
        {MODES.map((item) => (
          <label
            key={item.value}
            className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm ${
              mode === item.value ? 'border-primary bg-primary/5' : 'border-border bg-background'
            }`}
          >
            <input
              type="radio"
              name="auth-onboarding-mode"
              value={item.value}
              checked={mode === item.value}
              onChange={() => setMode(item.value)}
              className="mt-1"
            />
            <span>
              <span className="block font-medium text-foreground">{item.label}</span>
              <span className="mt-1 block text-muted-foreground">{item.description}</span>
            </span>
          </label>
        ))}
      </div>

      <div className="rounded-lg border border-border bg-muted/30 p-3">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={grandfather}
            onChange={(event) => setGrandfather(event.target.checked)}
            className="mt-1"
          />
          <span>
            <span className="block font-medium text-foreground">Keep current authorized users fully authorized</span>
            <span className="mt-1 block text-muted-foreground">
              Email-verified users created before the cutoff bypass identity and ZKID gates when strict modes are enabled.
            </span>
          </span>
        </label>
        {grandfather ? (
          <label className="mt-3 block text-sm">
            <span className="mb-1 block text-muted-foreground">Cutoff</span>
            <input
              type="datetime-local"
              value={legacyBefore}
              onChange={(event) => setLegacyBefore(event.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
            />
          </label>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="min-h-5 text-sm">
          {policy ? (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Fingerprint className="h-4 w-4" /> Active: {policy.mode.replace(/_/g, ' ').toLowerCase()}
            </span>
          ) : null}
          {message ? <p className="text-[#309113]">{message}</p> : null}
          {error ? <p className="text-destructive">{error}</p> : null}
        </div>
        <Button type="button" onClick={save} isLoading={saving}>
          Save Policy
        </Button>
      </div>
    </Card>
  );
}