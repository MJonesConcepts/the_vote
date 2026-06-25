'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, CheckCircle2, FileCheck2, RefreshCw, StopCircle, Video } from 'lucide-react';

import { Button, Card } from '@/components/ui';
import {
  identityVerification,
  type IdentityCaptureSession,
  type IdentityEvidenceType,
  type IdentityVerificationSummary,
} from '@/lib/api';

type CaptureMode = 'photo' | 'video';

type CaptureStep = {
  type: IdentityEvidenceType;
  label: string;
  mode: CaptureMode;
  required: boolean;
  cameraFacing: 'user' | 'environment';
  prompt: string;
};

const CAPTURE_STEPS: CaptureStep[] = [
  {
    type: 'ID_FRONT',
    label: 'ID document front',
    mode: 'photo',
    required: true,
    cameraFacing: 'environment',
    prompt: 'Place the ID in frame and capture it with the live camera.',
  },
  {
    type: 'SELFIE_VIDEO_WITH_ID',
    label: 'Selfie video with ID',
    mode: 'video',
    required: true,
    cameraFacing: 'user',
    prompt: 'Record yourself holding the ID beside your face for review.',
  },
  {
    type: 'ADDRESS_PROOF',
    label: 'Proof of address or region',
    mode: 'photo',
    required: true,
    cameraFacing: 'environment',
    prompt: 'Show the address or region evidence to the camera and capture it live.',
  },
  {
    type: 'ID_BACK',
    label: 'ID document back',
    mode: 'photo',
    required: false,
    cameraFacing: 'environment',
    prompt: 'Capture the back of the ID if it carries verification details.',
  },
  {
    type: 'OTHER',
    label: 'Other supporting evidence',
    mode: 'photo',
    required: false,
    cameraFacing: 'environment',
    prompt: 'Capture any extra supporting document live through the camera.',
  },
];

const VIDEO_MIME_OPTIONS = [
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4',
];

function statusBadge(status?: string) {
  if (status === 'APPROVED') return 'bg-[#DBFFE7] text-[#309113]';
  if (status === 'REJECTED' || status === 'REVOKED') return 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-200';
  if (status === 'PENDING') return 'bg-[#fff7db] text-[#8a6400]';
  return 'bg-muted text-muted-foreground';
}

function supportedVideoMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  return VIDEO_MIME_OPTIONS.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

function extensionForMime(mimeType: string) {
  if (mimeType.includes('mp4')) return 'mp4';
  if (mimeType.includes('webm')) return 'webm';
  return 'bin';
}

export function IdentityVerificationSettings() {
  const [summary, setSummary] = useState<IdentityVerificationSummary | null>(null);
  const [captureSession, setCaptureSession] = useState<IdentityCaptureSession | null>(null);
  const [selectedStep, setSelectedStep] = useState<IdentityEvidenceType>('ID_FRONT');
  const [loading, setLoading] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraMessage, setCameraMessage] = useState('');
  const [uploadingType, setUploadingType] = useState<string>('');
  const [recording, setRecording] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingStartedAtRef = useRef<string>('');

  const activeCase = summary?.activeCase ?? null;
  const userStatus = summary?.user?.identityVerificationStatus ?? 'NOT_STARTED';
  const selected = CAPTURE_STEPS.find((step) => step.type === selectedStep) || CAPTURE_STEPS[0];
  const uploadedTypes = useMemo(
    () => new Set((activeCase?.evidence ?? []).map((e) => e.type)),
    [activeCase]
  );
  const requiredComplete = CAPTURE_STEPS.filter((item) => item.required).every((item) => uploadedTypes.has(item.type));
  const canCapture = Boolean(activeCase && activeCase.status !== 'PENDING' && userStatus !== 'APPROVED');

  const stopCamera = () => {
    recorderRef.current?.state === 'recording' && recorderRef.current.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraReady(false);
    setCameraMessage('');
    setRecording(false);
  };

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
    return stopCamera;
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

  const beginCaptureSession = async () => {
    if (!activeCase) return null;
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const response = await identityVerification.startCaptureSession(activeCase.id);
      setCaptureSession(response.data);
      setMessage('Live capture session started.');
      return response.data;
    } catch (err: any) {
      setError(err?.message || 'Unable to start live capture session.');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const ensureCaptureSession = async () => {
    if (captureSession && Date.parse(captureSession.expiresAt) > Date.now() + 5000) return captureSession;
    return beginCaptureSession();
  };

  const startCamera = async (step: CaptureStep) => {
    if (!canCapture) return;
    setError('');
    setMessage('');
    setCameraMessage('Opening camera...');
    setCameraReady(false);
    setSelectedStep(step.type);
    setCameraLoading(true);
    stopCamera();
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('This device does not expose camera capture to the app.');
      }

      const constraints: MediaStreamConstraints = {
        video: { facingMode: { ideal: step.cameraFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: step.mode === 'video',
      };
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (firstError) {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: step.mode === 'video' });
      }

      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack) throw new Error('No camera video track was returned by this device.');

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.muted = true;
        videoRef.current.playsInline = true;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraReady(true);
      setCameraMessage('Camera ready. Frame the evidence, then capture it.');
    } catch (err: any) {
      stopCamera();
      const name = err?.name ? `${err.name}: ` : '';
      setError(`${name}${err?.message || 'Unable to open the camera.'}`);
      setCameraMessage('Camera did not start. Check app camera permissions and try again.');
    } finally {
      setCameraLoading(false);
    }
  };

  const uploadCapturedBlob = async (step: CaptureStep, blob: Blob, capturedAt: string) => {
    if (!activeCase) return;
    const session = await ensureCaptureSession();
    if (!session) return;

    setUploadingType(step.type);
    setError('');
    setMessage('');
    try {
      const ext = step.mode === 'photo' ? 'jpg' : extensionForMime(blob.type);
      await identityVerification.uploadEvidence(activeCase.id, step.type, blob, {
        captureSessionToken: session.token,
        clientCapturedAt: capturedAt,
        captureStep: step.type,
        clientTimezoneOffsetMinutes: new Date().getTimezoneOffset(),
        fileName: `${step.type.toLowerCase()}-${Date.now()}.${ext}`,
      });
      await loadStatus();
      setMessage(`${step.label} captured and logged.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to save live capture.');
    } finally {
      setUploadingType('');
    }
  };

  const capturePhoto = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    const step = selected;
    if (step.mode !== 'photo') return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const capturedAt = new Date().toISOString();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) {
      setError('Unable to capture still image from camera.');
      return;
    }
    await uploadCapturedBlob(step, blob, capturedAt);
  };

  const startRecording = async () => {
    const step = selected;
    if (step.mode !== 'video') return;
    if (!streamRef.current) await startCamera(step);
    if (!streamRef.current) return;
    if (typeof MediaRecorder === 'undefined') {
      setError('This browser does not support live video recording.');
      return;
    }

    const mimeType = supportedVideoMime();
    chunksRef.current = [];
    recordingStartedAtRef.current = new Date().toISOString();
    const recorder = new MediaRecorder(streamRef.current, mimeType ? { mimeType } : undefined);
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = async () => {
      const type = recorder.mimeType || mimeType || 'video/webm';
      const blob = new Blob(chunksRef.current, { type });
      chunksRef.current = [];
      setRecording(false);
      if (blob.size === 0) {
        setError('No video data was recorded.');
        return;
      }
      await uploadCapturedBlob(step, blob, recordingStartedAtRef.current || new Date().toISOString());
    };
    recorder.start();
    setRecording(true);
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const submitCase = async () => {
    if (!activeCase) return;
    setError('');
    setMessage('');
    setLoading(true);
    try {
      await identityVerification.submitCase(activeCase.id);
      stopCamera();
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
              Complete the live camera checks for superuser review before civic actions unlock.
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
                        ? activeCase.decisionReason || 'Rejected. Complete a fresh live capture and resubmit.'
                        : 'Capture the required evidence live, then submit for review.'}
                  </p>
                </div>
                <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${statusBadge(activeCase.status)}`}>
                  {activeCase.status}
                </span>
              </div>
            </div>

            {canCapture ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]">
                <div className="space-y-2">
                  {CAPTURE_STEPS.map((step) => {
                    const uploaded = uploadedTypes.has(step.type);
                    const selectedStepClass = selectedStep === step.type ? 'border-primary bg-primary/5' : 'border-border bg-muted/20';
                    return (
                      <button
                        key={step.type}
                        type="button"
                        onClick={() => startCamera(step)}
                        className={`w-full rounded-xl border p-4 text-left transition-colors hover:bg-muted/40 ${selectedStepClass}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-medium text-foreground">{step.label}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{step.required ? 'Required' : 'Optional'} - {step.mode === 'photo' ? 'still camera' : 'video camera'}</p>
                          </div>
                          {uploaded ? <CheckCircle2 className="h-5 w-5 text-[#309113]" /> : step.mode === 'photo' ? <Camera className="h-5 w-5 text-muted-foreground" /> : <Video className="h-5 w-5 text-muted-foreground" />}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="min-w-0 rounded-xl border border-border bg-muted/10 p-4">
                  <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="font-medium text-foreground">{selected.label}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{selected.prompt}</p>
                    </div>
                    <Button type="button" size="sm" variant="secondary" onClick={beginCaptureSession} isLoading={loading}>
                      <RefreshCw className="mr-2 h-4 w-4" /> Session
                    </Button>
                  </div>

                  <div className="overflow-hidden rounded-xl border border-border bg-black">
                    <video ref={videoRef} muted playsInline autoPlay onCanPlay={() => setCameraReady(Boolean(streamRef.current))} className="aspect-video w-full object-contain" />
                  </div>
                  <canvas ref={canvasRef} className="hidden" />
                  {cameraMessage ? (
                    <p className="mt-3 rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">{cameraMessage}</p>
                  ) : null}

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button type="button" variant="secondary" onClick={() => startCamera(selected)} isLoading={cameraLoading}>
                      <Camera className="mr-2 h-4 w-4" /> Open Camera
                    </Button>
                    {selected.mode === 'photo' ? (
                      <Button type="button" onClick={capturePhoto} disabled={!cameraReady || Boolean(uploadingType)} isLoading={uploadingType === selected.type}>
                        Capture Still
                      </Button>
                    ) : recording ? (
                      <Button type="button" variant="danger" onClick={stopRecording}>
                        <StopCircle className="mr-2 h-4 w-4" /> Stop and Save
                      </Button>
                    ) : (
                      <Button type="button" onClick={startRecording} disabled={Boolean(uploadingType)} isLoading={uploadingType === selected.type}>
                        <Video className="mr-2 h-4 w-4" /> Record Video
                      </Button>
                    )}
                    <Button type="button" variant="ghost" onClick={stopCamera}>Close Camera</Button>
                  </div>

                  {captureSession ? (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Session {captureSession.captureSessionId.slice(0, 8)} expires {new Date(captureSession.expiresAt).toLocaleTimeString()}.
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {activeCase.evidence?.length ? (
              <div className="rounded-xl bg-muted/20 p-4">
                <p className="mb-3 flex items-center gap-2 text-sm font-medium text-foreground">
                  <FileCheck2 className="h-4 w-4 text-[#30AD08]" /> Captured evidence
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

            {canCapture ? (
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
