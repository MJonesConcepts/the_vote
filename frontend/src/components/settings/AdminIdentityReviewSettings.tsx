'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, Eye, RotateCcw, X, XCircle, ZoomIn, ZoomOut, RefreshCw } from 'lucide-react';

import { Button, Card, Input } from '@/components/ui';
import {
  adminIdentityVerification,
  getToken,
  type IdentityEvidence,
  type IdentityVerificationCase,
} from '@/lib/api';

const STATUS_OPTIONS = ['PENDING', 'APPROVED', 'REJECTED', 'REVOKED', 'DRAFT'];
const REVIEW_CHECKS = [
  { key: 'name', label: 'Name' },
  { key: 'region', label: 'Region' },
  { key: 'raceOrColor', label: 'Race or color' },
  { key: 'age', label: 'Age' },
] as const;
const ISSUE_OPTIONS = [
  { key: 'unreadableDocument', label: 'Unreadable document' },
  { key: 'blurryPhoto', label: 'Blurry photo' },
  { key: 'croppedPhoto', label: 'Cropped photo' },
  { key: 'expiredId', label: 'Expired ID' },
  { key: 'badAddress', label: 'Bad address' },
  { key: 'idMismatch', label: 'ID mismatch' },
  { key: 'blankCaptures', label: 'Blank captures' },
  { key: 'other', label: 'Other' },
] as const;

type ReviewCheckKey = (typeof REVIEW_CHECKS)[number]['key'];
type IssueKey = (typeof ISSUE_OPTIONS)[number]['key'];
type ReviewChecks = Record<ReviewCheckKey, boolean>;
type AgeStatus = '17_PLUS' | '16_PARENT' | 'UNDER_16';

const DEFAULT_REVIEW_CHECKS: ReviewChecks = {
  name: false,
  region: false,
  raceOrColor: false,
  age: false,
};

function badgeClass(status?: string) {
  if (status === 'APPROVED') return 'bg-[#DBFFE7] text-[#309113]';
  if (status === 'REJECTED' || status === 'REVOKED') return 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-200';
  if (status === 'PENDING') return 'bg-[#fff7db] text-[#8a6400]';
  return 'bg-muted text-muted-foreground';
}

function buildDecisionReason(baseReason: string, issueFlags: IssueKey[], otherIssue: string) {
  const issueLabels = ISSUE_OPTIONS.filter((item) => issueFlags.includes(item.key)).map((item) => item.label);
  const parts = [baseReason.trim()];
  if (issueLabels.length) parts.push(`Issues: ${issueLabels.join(', ')}`);
  if (otherIssue.trim()) parts.push(`Other: ${otherIssue.trim()}`);
  return parts.filter(Boolean).join('\n');
}

function ageRequirementMet(ageStatus: AgeStatus, parentVerified: boolean) {
  return ageStatus === '17_PLUS' || (ageStatus === '16_PARENT' && parentVerified);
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
  const [reviewChecks, setReviewChecks] = useState<ReviewChecks>(DEFAULT_REVIEW_CHECKS);
  const [ageStatus, setAgeStatus] = useState<AgeStatus>('17_PLUS');
  const [parentVerified, setParentVerified] = useState(false);
  const [issueFlags, setIssueFlags] = useState<IssueKey[]>([]);
  const [otherIssue, setOtherIssue] = useState('');
  const [preview, setPreview] = useState<{ url: string; mimeType: string; label: string } | null>(null);
  const [previewZoom, setPreviewZoom] = useState(1);

  const selectedEvidence = useMemo(() => selected?.evidence ?? [], [selected]);
  const captureAuditEvents = useMemo(
    () => (selected?.auditEvents ?? []).filter((event) =>
      event.eventType === 'CAPTURE_SESSION_STARTED' || event.eventType === 'EVIDENCE_CAPTURED'
    ),
    [selected]
  );
  const canApproveAge = ageRequirementMet(ageStatus, parentVerified);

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
      setReviewChecks(DEFAULT_REVIEW_CHECKS);
      setAgeStatus('17_PLUS');
      setParentVerified(false);
      setIssueFlags([]);
      setOtherIssue('');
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

  const toggleReviewCheck = (key: ReviewCheckKey) => {
    setReviewChecks((current) => ({ ...current, [key]: !current[key] }));
  };

  const toggleIssue = (key: IssueKey) => {
    setIssueFlags((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    );
  };

  const previewEvidence = async (evidence: IdentityEvidence) => {
    if (!selected) return;
    setError('');
    try {
      const token = getToken();
      const response = await fetch(adminIdentityVerification.evidenceUrl(selected.id, evidence.id), {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!response.ok) throw new Error(`Unable to load evidence (${response.status})`);
      const mimeType = response.headers.get('content-type') || evidence.mimeType || 'application/octet-stream';
      const arrayBuffer = await response.arrayBuffer();
      const blob = new Blob([arrayBuffer], { type: mimeType });
      if (preview?.url) URL.revokeObjectURL(preview.url);
      setPreview({ url: URL.createObjectURL(blob), mimeType, label: evidence.type });
    } catch (err: any) {
      setError(err?.message || 'Unable to preview evidence.');
    }
  };

  const closePreview = () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    setPreview(null);
    setPreviewZoom(1);
  };

  const zoomPreview = (delta: number) => {
    setPreviewZoom((current) => Math.min(4, Math.max(0.5, Number((current + delta).toFixed(2)))));
  };

  const approve = async () => {
    if (!selected) return;
    if (!canApproveAge) {
      setError('Age requirement is not met. A 16-year-old needs verified parent approval before approval.');
      return;
    }
    setLoading(true);
    setError('');
    setMessage('');
    try {
      await adminIdentityVerification.approve(selected.id, {
        decisionReason: buildDecisionReason(decisionReason || 'Approved', issueFlags, otherIssue),
        ageRequirementMet: canApproveAge,
        ageStatus,
        parentVerified,
        verifiedRegion,
        verifiedNationality,
        reviewChecks,
        issueFlags,
        otherIssue,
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
    const reason = buildDecisionReason(decisionReason, issueFlags, otherIssue);
    if (!reason.trim()) {
      setError('Enter a decision reason or choose at least one issue before rejecting.');
      return;
    }
    setLoading(true);
    setError('');
    setMessage('');
    try {
      await adminIdentityVerification.reject(selected.id, {
        reason,
        ageRequirementMet: canApproveAge,
        ageStatus,
        parentVerified,
        reviewChecks,
        issueFlags,
        otherIssue,
      });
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
    const reason = buildDecisionReason(decisionReason, issueFlags, otherIssue);
    if (!reason.trim()) {
      setError('Enter a reason before revoking.');
      return;
    }
    setLoading(true);
    setError('');
    setMessage('');
    try {
      await adminIdentityVerification.revoke(selected.id, reason);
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
            <p className="mt-1 text-sm text-muted-foreground">Review submitted ID evidence and make clerk verification decisions.</p>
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

                <div className="rounded-xl border border-border bg-card p-3">
                  <p className="text-sm font-medium text-foreground">Verified categories</p>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {REVIEW_CHECKS.map((item) => (
                      <label key={item.key} className="flex items-center gap-2 rounded-lg bg-muted/30 px-3 py-2 text-sm text-foreground">
                        <input type="checkbox" checked={reviewChecks[item.key]} onChange={() => toggleReviewCheck(item.key)} className="h-4 w-4" />
                        {item.label}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card p-3">
                  <p className="text-sm font-medium text-foreground">Age decision</p>
                  <div className="mt-3 grid grid-cols-1 gap-2">
                    <label className="flex items-center gap-2 text-sm text-foreground">
                      <input type="radio" checked={ageStatus === '17_PLUS'} onChange={() => setAgeStatus('17_PLUS')} />
                      17 years or older
                    </label>
                    <label className="flex items-center gap-2 text-sm text-foreground">
                      <input type="radio" checked={ageStatus === '16_PARENT'} onChange={() => setAgeStatus('16_PARENT')} />
                      16 years old with parent permission
                    </label>
                    <label className="flex items-center gap-2 text-sm text-foreground">
                      <input type="radio" checked={ageStatus === 'UNDER_16'} onChange={() => setAgeStatus('UNDER_16')} />
                      Under minimum age
                    </label>
                    <label className="flex items-center gap-2 text-sm text-foreground">
                      <input type="checkbox" checked={parentVerified} onChange={(event) => setParentVerified(event.target.checked)} disabled={ageStatus !== '16_PARENT'} className="h-4 w-4" />
                      Parent verified
                    </label>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card p-3">
                  <p className="text-sm font-medium text-foreground">Verification issues</p>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {ISSUE_OPTIONS.map((item) => (
                      <label key={item.key} className="flex items-center gap-2 rounded-lg bg-muted/30 px-3 py-2 text-sm text-foreground">
                        <input type="checkbox" checked={issueFlags.includes(item.key)} onChange={() => toggleIssue(item.key)} className="h-4 w-4" />
                        {item.label}
                      </label>
                    ))}
                  </div>
                  {issueFlags.includes('other') ? (
                    <textarea value={otherIssue} onChange={(event) => setOtherIssue(event.target.value)} rows={2} placeholder="Describe the issue" className="mt-3 w-full resize-none rounded-xl border border-border bg-input px-4 py-3 text-foreground" />
                  ) : null}
                </div>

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

                <div className="space-y-2 rounded-xl border border-border bg-card p-3">
                  <p className="text-sm font-medium text-foreground">Vouches</p>
                  {selected.vouchTokens?.length ? selected.vouchTokens.map((token) => {
                    const expired = new Date(token.expiresAt).getTime() <= Date.now();
                    const active = token.status === 'ACTIVE' && !token.revokedAt && !token.redeemedAt && !expired;
                    return (
                      <div key={token.id} className="rounded-lg bg-muted/30 p-3 text-xs text-muted-foreground">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-foreground">
                            {token.voucher?.displayName || token.voucher?.username || 'Unknown voucher'}
                          </span>
                          <span className={`rounded-full px-2.5 py-1 font-semibold ${active ? 'bg-[#DBFFE7] text-[#309113]' : 'bg-muted text-muted-foreground'}`}>
                            {expired && token.status === 'ACTIVE' ? 'EXPIRED' : token.status}
                          </span>
                        </div>
                        <p className="mt-1">For: {token.targetEmail}</p>
                        {token.voucher?.verifiedRegion || token.voucher?.verifiedNationality ? (
                          <p className="mt-1">Voucher region: {[token.voucher.verifiedRegion, token.voucher.verifiedNationality].filter(Boolean).join(' - ')}</p>
                        ) : null}
                        <p className="mt-1">Expires: {new Date(token.expiresAt).toLocaleString()}</p>
                        {token.redeemedAt ? <p className="mt-1 text-primary">Redeemed: {new Date(token.redeemedAt).toLocaleString()}</p> : null}
                        {token.revokedAt ? <p className="mt-1 text-red-500">Revoked: {new Date(token.revokedAt).toLocaleString()}</p> : null}
                      </div>
                    );
                  }) : (
                    <p className="rounded-lg bg-muted/30 p-3 text-sm text-muted-foreground">No vouches found for this applicant.</p>
                  )}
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


                <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                  <Button type="button" variant="danger" onClick={reject} isLoading={loading}>
                    <XCircle className="mr-2 h-4 w-4" /> Reject
                  </Button>
                  <Button type="button" variant="secondary" onClick={revoke} isLoading={loading}>
                    Revoke
                  </Button>
                  <Button type="button" onClick={approve} isLoading={loading} disabled={!canApproveAge}>
                    <CheckCircle2 className="mr-2 h-4 w-4" /> Approve
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>
      {preview ? (
        <div className="fixed inset-0 z-[70] flex flex-col bg-black text-white">
          <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-black/95 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{preview.label}</p>
              <p className="text-xs text-white/60">{preview.mimeType} - {Math.round(previewZoom * 100)}%</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={() => zoomPreview(-0.25)}>
                <ZoomOut className="mr-2 h-4 w-4" /> Zoom out
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => zoomPreview(0.25)}>
                <ZoomIn className="mr-2 h-4 w-4" /> Zoom in
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => setPreviewZoom(1)}>
                <RotateCcw className="mr-2 h-4 w-4" /> Reset
              </Button>
              <a href={preview.url} download={`${preview.label.toLowerCase()}`} className="inline-flex h-9 items-center justify-center rounded-lg bg-white px-3 text-sm font-medium text-black">
                <Download className="mr-2 h-4 w-4" /> Download
              </a>
              <Button type="button" size="sm" variant="ghost" onClick={closePreview}>
                <X className="mr-2 h-4 w-4" /> Close
              </Button>
            </div>
          </header>
          <div className="min-h-0 flex-1 overflow-auto bg-black p-4">
            <div className="flex min-h-full items-center justify-center">
              {preview.mimeType.startsWith('image/') ? (
                <img
                  src={preview.url}
                  alt={preview.label}
                  style={{ transform: `scale(${previewZoom})` }}
                  className="max-h-[86vh] max-w-[92vw] origin-center rounded bg-black object-contain transition-transform"
                />
              ) : preview.mimeType.startsWith('video/') ? (
                <video
                  key={preview.url}
                  src={preview.url}
                  controls
                  playsInline
                  preload="metadata"
                  style={{ transform: `scale(${previewZoom})` }}
                  className="max-h-[86vh] max-w-[92vw] origin-center rounded bg-black object-contain transition-transform"
                />
              ) : (
                <a href={preview.url} target="_blank" rel="noreferrer" className="text-sm text-white underline">Open document</a>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}