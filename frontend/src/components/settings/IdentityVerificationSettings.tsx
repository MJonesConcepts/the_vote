'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileCheck2, UploadCloud } from 'lucide-react';

import { Button, Card } from '@/components/ui';
import {
  identityVerification,
  type IdentityEvidenceType,
  type IdentityVerificationSummary,
} from '@/lib/api';

const REQUIRED_EVIDENCE: { type: IdentityEvidenceType; label: string; accept: string }[] = [
  { type: 'ID_FRONT', label: 'ID document front', accept: 'image/jpeg,image/png,application/pdf' },
  { type: 'SELFIE_VIDEO_WITH_ID', label: 'Selfie video holding ID', accept: 'video/mp4,video/quicktime,video/webm' },
  { type: 'ADDRESS_PROOF', label: 'Proof of address or region', accept: 'image/jpeg,image/png,application/pdf' },
];

const OPTIONAL_EVIDENCE: { type: IdentityEvidenceType; label: string; accept: string }[] = [
  { type: 'ID_BACK', label: 'ID document back', accept: 'image/jpeg,image/png,application/pdf' },
  { type: 'OTHER', label: 'Other supporting document', accept: 'image/jpeg,image/png,application/pdf' },
];

function statusBadge(status?: string) {
  if (status === 'APPROVED') return 'bg-[#DBFFE7] text-[#309113]';
  if (status === 'REJECTED' || status === 'REVOKED') return 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-200';
  if (status === 'PENDING') return 'bg-[#fff7db] text-[#8a6400]';
  return 'bg-muted text-muted-foreground';
}

export function IdentityVerificationSettings() {
  const [summary, setSummary] = useState<IdentityVerificationSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploadingType, setUploadingType] = useState<string>('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const activeCase = summary?.activeCase ?? null;
  const userStatus = summary?.user?.identityVerificationStatus ?? 'NOT_STARTED';
  const uploadedTypes = useMemo(
    () => new Set((activeCase?.evidence ?? []).map((e) => e.type)),
    [activeCase]
  );
  const requiredComplete = REQUIRED_EVIDENCE.every((item) => uploadedTypes.has(item.type));

  const loadStatus = async () => {
    setError('');
    setLoading(true);
    try {
      const response = await identityVerification.status();
      setSummary(response.data);
    } catch (err: any) {
      setError(err?.message || 'Unable to load identity verification status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const startCase = async () => {
    setError('');
    setMessage('');
    setLoading(true);
    try {
      await identityVerification.createCase();
      await loadStatus();
      setMessage('Identity verification case is ready.');
    } catch (err: any) {
      setError(err?.message || 'Unable to start identity verification.');
    } finally {
      setLoading(false);
    }
  };

  const uploadEvidence = async (type: IdentityEvidenceType, file?: File | null) => {
    if (!file || !activeCase) return;
    setError('');
    setMessage('');
    setUploadingType(type);
    try {
      await identityVerification.uploadEvidence(activeCase.id, type, file);
      await loadStatus();
      setMessage('Evidence uploaded.');
    } catch (err: any) {
      setError(err?.message || 'Unable to upload evidence.');
    } finally {
      setUploadingType('');
    }
  };

  const submitCase = async () => {
    if (!activeCase) return;
    setError('');
    setMessage('');
    setLoading(true);
    try {
      await identityVerification.submitCase(activeCase.id);
      await loadStatus();
      setMessage('Identity verification submitted for review.');
    } catch (err: any) {
      setError(err?.message || 'Unable to submit identity verification.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Identity Verification</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Submit ID, selfie video, and address evidence for manual review before civic actions unlock.
            </p>
          </div>
          <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${statusBadge(userStatus)}`}>
            {userStatus.replace(/_/g, ' ')}
          </span>
        </div>

        {message ? <p className="mt-4 rounded-lg bg-[#DBFFE7] p-3 text-sm text-[#309113]">{message}</p> : null}
        {error ? <p className="mt-4 rounded-lg bg-red-100 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">{error}</p> : null}

        {!activeCase && userStatus !== 'APPROVED' ? (
          <div className="mt-5 rounded-xl bg-muted/30 p-4">
            <Button type="button" onClick={startCase} isLoading={loading}>
              Start Identity Verification
            </Button>
          </div>
        ) : null}

        {activeCase ? (
          <div className="mt-5 space-y-5">
            <div className="rounded-xl bg-muted/30 p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-foreground">Case {activeCase.id.slice(0, 8)}</p>
                  <p className="text-sm text-muted-foreground">
                    {activeCase.status === 'PENDING'
                      ? 'Submitted and waiting for review.'
                      : activeCase.status === 'REJECTED'
                        ? activeCase.decisionReason || 'Rejected. Upload updated evidence and resubmit.'
                        : 'Upload the required evidence, then submit for review.'}
                  </p>
                </div>
                <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${statusBadge(activeCase.status)}`}>
                  {activeCase.status}
                </span>
              </div>
            </div>

            {activeCase.status !== 'PENDING' ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {[...REQUIRED_EVIDENCE, ...OPTIONAL_EVIDENCE].map((item) => {
                  const uploaded = uploadedTypes.has(item.type);
                  return (
                    <label key={item.type} className="block rounded-xl border border-border bg-muted/20 p-4">
                      <div className="mb-3 flex items-start justify-between gap-3">
                        <div>
                          <p className="font-medium text-foreground">{item.label}</p>
                          <p className="text-xs text-muted-foreground">{item.type}</p>
                        </div>
                        {uploaded ? <CheckCircle2 className="h-5 w-5 text-[#309113]" /> : <UploadCloud className="h-5 w-5 text-muted-foreground" />}
                      </div>
                      <input
                        type="file"
                        accept={item.accept}
                        className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary-foreground"
                        disabled={Boolean(uploadingType)}
                        onChange={(event) => uploadEvidence(item.type, event.target.files?.[0])}
                      />
                      {uploadingType === item.type ? <p className="mt-2 text-xs text-muted-foreground">Uploading...</p> : null}
                    </label>
                  );
                })}
              </div>
            ) : null}

            {activeCase.evidence?.length ? (
              <div className="rounded-xl bg-muted/20 p-4">
                <p className="mb-3 flex items-center gap-2 text-sm font-medium text-foreground">
                  <FileCheck2 className="h-4 w-4 text-[#30AD08]" /> Uploaded evidence
                </p>
                <div className="space-y-2 text-sm text-muted-foreground">
                  {activeCase.evidence.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-card p-3">
                      <span>{item.type}</span>
                      <span>{Math.round(item.sizeBytes / 1024)} KB - {item.scanStatus}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {activeCase.status !== 'PENDING' ? (
              <div className="flex justify-end">
                <Button type="button" onClick={submitCase} disabled={!requiredComplete} isLoading={loading}>
                  Submit for Review
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
