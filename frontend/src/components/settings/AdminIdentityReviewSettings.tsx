'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Eye, RefreshCw, XCircle } from 'lucide-react';

import { Button, Card, Input } from '@/components/ui';
import {
  adminIdentityVerification,
  getToken,
  type IdentityEvidence,
  type IdentityVerificationCase,
} from '@/lib/api';

const STATUS_OPTIONS = ['PENDING', 'APPROVED', 'REJECTED', 'REVOKED', 'DRAFT'];

function badgeClass(status?: string) {
  if (status === 'APPROVED') return 'bg-[#DBFFE7] text-[#309113]';
  if (status === 'REJECTED' || status === 'REVOKED') return 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-200';
  if (status === 'PENDING') return 'bg-[#fff7db] text-[#8a6400]';
  return 'bg-muted text-muted-foreground';
}

export function AdminIdentityReviewSettings() {
  const [status, setStatus] = useState('PENDING');
  const [cases, setCases] = useState<IdentityVerificationCase[]>([]);
  const [selected, setSelected] = useState<IdentityVerificationCase | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [decisionReason, setDecisionReason] = useState('');
  const [verifiedRegion, setVerifiedRegion] = useState('');
  const [verifiedNationality, setVerifiedNationality] = useState('');
  const [ageOver18, setAgeOver18] = useState(true);
  const [preview, setPreview] = useState<{ url: string; mimeType: string; label: string } | null>(null);

  const selectedEvidence = useMemo(() => selected?.evidence ?? [], [selected]);
  const captureAuditEvents = useMemo(
    () => (selected?.auditEvents ?? []).filter((event) =>
      event.eventType === 'CAPTURE_SESSION_STARTED' || event.eventType === 'EVIDENCE_CAPTURED'
    ),
    [selected]
  );

  const loadCases = async () => {
    setError('');
    setLoading(true);
    try {
      const response = await adminIdentityVerification.list(status);
      setCases(response.data.cases || []);
      if (selected && !response.data.cases.some((item) => item.id === selected.id)) {
        setSelected(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load identity verification queue.');
    } finally {
      setLoading(false);
    }
  };

  const loadDetail = async (caseId: string) => {
    setError('');
    setLoading(true);
    try {
      const response = await adminIdentityVerification.detail(caseId);
      setSelected(response.data);
      setDecisionReason(response.data.decisionReason || '');
      setVerifiedRegion(response.data.user?.verifiedRegion || response.data.user?.region || response.data.user?.location || '');
      setVerifiedNationality(response.data.user?.verifiedNationality || response.data.user?.nationality || '');
    } catch (err: any) {
      setError(err?.message || 'Unable to load identity verification case.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCases();
  }, [status]);

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview?.url]);

  const previewEvidence = async (evidence: IdentityEvidence) => {
    if (!selected) return;
    setError('');
    try {
      const token = getToken();
      const response = await fetch(adminIdentityVerification.evidenceUrl(selected.id, evidence.id), {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!response.ok) throw new Error(`Unable to load evidence (${response.status})`);
      const blob = await response.blob();
      if (preview?.url) URL.revokeObjectURL(preview.url);
      setPreview({ url: URL.createObjectURL(blob), mimeType: evidence.mimeType, label: evidence.type });
    } catch (err: any) {
      setError(err?.message || 'Unable to preview evidence.');
    }
  };

  const approve = async () => {
    if (!selected) return;
    setLoading(true);
    setError('');
    setMessage('');
    try {
      await adminIdentityVerification.approve(selected.id, {
        decisionReason: decisionReason || 'Approved',
        ageOver18,
        verifiedRegion,
        verifiedNationality,
      });
      setMessage('Identity verification approved. User remains locked until authenticator/ZKID setup.');
      await loadCases();
      await loadDetail(selected.id);
    } catch (err: any) {
      setError(err?.message || 'Unable to approve case.');
    } finally {
      setLoading(false);
    }
  };

  const reject = async () => {
    if (!selected) return;
    if (!decisionReason.trim()) {
      setError('Enter a decision reason before rejecting.');
      return;
    }
    setLoading(true);
    setError('');
    setMessage('');
    try {
      await adminIdentityVerification.reject(selected.id, decisionReason);
      setMessage('Identity verification rejected and user notified.');
      await loadCases();
      await loadDetail(selected.id);
    } catch (err: any) {
      setError(err?.message || 'Unable to reject case.');
    } finally {
      setLoading(false);
    }
  };

  const revoke = async () => {
    if (!selected) return;
    if (!decisionReason.trim()) {
      setError('Enter a reason before revoking.');
      return;
    }
    setLoading(true);
    setError('');
    setMessage('');
    try {
      await adminIdentityVerification.revoke(selected.id, decisionReason);
      setMessage('Identity verification revoked and user locked.');
      await loadCases();
      await loadDetail(selected.id);
    } catch (err: any) {
      setError(err?.message || 'Unable to revoke case.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Identity Review</h2>
            <p className="mt-1 text-sm text-muted-foreground">Review submitted ID evidence and make manual verification decisions.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground">
              {STATUS_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <Button type="button" size="sm" variant="secondary" onClick={loadCases} isLoading={loading}>
              <RefreshCw className="mr-2 h-4 w-4" /> Refresh
            </Button>
          </div>
        </div>

        {message ? <p className="mt-4 rounded-lg bg-[#DBFFE7] p-3 text-sm text-[#309113]">{message}</p> : null}
        {error ? <p className="mt-4 rounded-lg bg-red-100 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">{error}</p> : null}

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]">
          <div className="space-y-2">
            {cases.length === 0 ? (
              <div className="rounded-xl bg-muted/30 p-4 text-sm text-muted-foreground">No cases in this queue.</div>
            ) : cases.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => loadDetail(item.id)}
                className="w-full rounded-xl border border-border bg-muted/20 p-3 text-left transition-colors hover:bg-muted/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">@{item.user?.username || 'unknown'}</span>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badgeClass(item.status)}`}>{item.status}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{item.user?.email}</p>
                <p className="mt-1 text-xs text-muted-foreground">Evidence: {item._count?.evidence ?? item.evidence?.length ?? 0}</p>
              </button>
            ))}
          </div>

          <div className="min-w-0 rounded-xl border border-border bg-muted/10 p-4">
            {!selected ? (
              <p className="text-sm text-muted-foreground">Select a case to review.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="font-semibold text-foreground">{selected.user?.displayName || selected.user?.username}</h3>
                    <p className="text-sm text-muted-foreground">{selected.user?.email}</p>
                    <p className="text-sm text-muted-foreground">Claimed: {selected.user?.location || selected.user?.region || 'unknown'} - {selected.user?.nationality || 'nationality unknown'}</p>
                  </div>
                  <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${badgeClass(selected.status)}`}>{selected.status}</span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input label="Verified region" value={verifiedRegion} onChange={(event) => setVerifiedRegion(event.target.value)} />
                  <Input label="Verified nationality" value={verifiedNationality} onChange={(event) => setVerifiedNationality(event.target.value)} />
                </div>
                <label className="flex items-center gap-2 text-sm text-foreground">
                  <input type="checkbox" checked={ageOver18} onChange={(event) => setAgeOver18(event.target.checked)} className="h-4 w-4" />
                  Age verified as 18+
                </label>

                <div>
                  <label className="mb-2 block text-sm font-medium text-foreground">Decision reason</label>
                  <textarea value={decisionReason} onChange={(event) => setDecisionReason(event.target.value)} rows={3} className="w-full resize-none rounded-xl border border-border bg-input px-4 py-3 text-foreground" />
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">Evidence</p>
                  {selectedEvidence.length === 0 ? <p className="text-sm text-muted-foreground">No evidence uploaded.</p> : selectedEvidence.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-card p-3 text-sm">
                      <div>
                        <p className="font-medium text-foreground">{item.type}</p>
                        <p className="text-xs text-muted-foreground">{Math.round(item.sizeBytes / 1024)} KB - {item.mimeType}</p>
                      </div>
                      <Button type="button" size="sm" variant="secondary" onClick={() => previewEvidence(item)}>
                        <Eye className="mr-2 h-4 w-4" /> View
                      </Button>
                    </div>
                  ))}
                </div>

                {captureAuditEvents.length ? (
                  <div className="space-y-2 rounded-xl border border-border bg-card p-3">
                    <p className="text-sm font-medium text-foreground">Live capture log</p>
                    {captureAuditEvents.map((event) => {
                      const metadata = event.metadata || {};
                      return (
                        <div key={event.id} className="rounded-lg bg-muted/30 p-3 text-xs text-muted-foreground">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-medium text-foreground">{event.eventType.replace(/_/g, ' ')}</span>
                            <span>{new Date(event.createdAt).toLocaleString()}</span>
                          </div>
                          {metadata.captureSessionId ? <p className="mt-1">Session: {String(metadata.captureSessionId).slice(0, 8)}</p> : null}
                          {metadata.type ? <p className="mt-1">Evidence: {metadata.type}</p> : null}
                          {metadata.clientCapturedAt ? <p className="mt-1">Client captured: {new Date(metadata.clientCapturedAt).toLocaleString()}</p> : null}
                          {metadata.serverReceivedAt ? <p className="mt-1">Server received: {new Date(metadata.serverReceivedAt).toLocaleString()}</p> : null}
                          {metadata.sha256 ? <p className="mt-1 break-all">SHA-256: {metadata.sha256}</p> : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                {preview ? (
                  <div className="rounded-xl border border-border bg-card p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-foreground">{preview.label}</p>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setPreview(null)}>Close</Button>
                    </div>
                    {preview.mimeType.startsWith('image/') ? (
                      <img src={preview.url} alt={preview.label} className="max-h-[420px] w-full rounded-lg object-contain" />
                    ) : preview.mimeType.startsWith('video/') ? (
                      <video src={preview.url} controls className="max-h-[420px] w-full rounded-lg" />
                    ) : (
                      <a href={preview.url} target="_blank" rel="noreferrer" className="text-sm text-primary underline">Open document</a>
                    )}
                  </div>
                ) : null}

                <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                  <Button type="button" variant="danger" onClick={reject} isLoading={loading}>
                    <XCircle className="mr-2 h-4 w-4" /> Reject
                  </Button>
                  <Button type="button" variant="secondary" onClick={revoke} isLoading={loading}>
                    Revoke
                  </Button>
                  <Button type="button" onClick={approve} isLoading={loading}>
                    <CheckCircle2 className="mr-2 h-4 w-4" /> Approve
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
