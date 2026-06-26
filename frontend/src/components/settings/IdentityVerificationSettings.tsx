'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, CheckCircle2, ChevronLeft, ChevronRight, FileCheck2, StopCircle, Video } from 'lucide-react';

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
  actionLabel: string;
};

const CAPTURE_STEPS: CaptureStep[] = [
  {
    type: 'ID_FRONT',
    label: 'ID document front',
    mode: 'photo',
    required: true,
    cameraFacing: 'environment',
    prompt: 'Place the front of your ID inside the camera frame.',
    actionLabel: 'Capture ID front',
  },
  {
    type: 'SELFIE_VIDEO_WITH_ID',
    label: 'Selfie video with ID',
    mode: 'video',
    required: true,
    cameraFacing: 'user',
    prompt: 'Hold your ID beside your face and record a short live video.',
    actionLabel: 'Record selfie video',
  },
  {
    type: 'ADDRESS_PROOF',
    label: 'Proof of address or region',
    mode: 'photo',
    required: true,
    cameraFacing: 'environment',
    prompt: 'Show your address or region proof clearly in the camera frame.',
    actionLabel: 'Capture proof',
  },
  {
    type: 'ID_BACK',
    label: 'ID document back',
    mode: 'photo',
    required: false,
    cameraFacing: 'environment',
    prompt: 'Capture the back of the ID if it carries verification details.',
    actionLabel: 'Capture ID back',
  },
  {
    type: 'OTHER',
    label: 'Other supporting evidence',
    mode: 'photo',
    required: false,
    cameraFacing: 'environment',
    prompt: 'Capture any extra supporting document live through the camera.',
    actionLabel: 'Capture support',
  },
];

const REQUIRED_STEPS = CAPTURE_STEPS.filter((step) => step.required);
const VIDEO_MIME_OPTIONS = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];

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
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraMessage, setCameraMessage] = useState('');
  const [cameraLandscape, setCameraLandscape] = useState(true);
  const [finalizingRecording, setFinalizingRecording] = useState(false);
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
  const wizardRef = useRef<HTMLDivElement | null>(null);

  const activeCase = summary?.activeCase ?? null;
  const userStatus = summary?.user?.identityVerificationStatus ?? 'NOT_STARTED';
  const currentStep = CAPTURE_STEPS[currentStepIndex] || CAPTURE_STEPS[0];
  const uploadedTypes = useMemo(
    () => new Set((activeCase?.evidence ?? []).map((e) => e.type)),
    [activeCase]
  );
  const requiredComplete = REQUIRED_STEPS.every((item) => uploadedTypes.has(item.type));
  const completedRequiredCount = REQUIRED_STEPS.filter((item) => uploadedTypes.has(item.type)).length;
  const canCapture = Boolean(activeCase && activeCase.status !== 'PENDING' && userStatus !== 'APPROVED');
  const canRecordVideo = cameraReady && !finalizingRecording && !uploadingType;

  const stopCamera = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraReady(false);
    setCameraMessage('');
    setCameraLandscape(true);
    setFinalizingRecording(false);
    setRecording(false);
  };

  const updateCameraReadiness = () => {
    const video = videoRef.current;
    if (!video || !streamRef.current) return;
    const width = video.videoWidth;
    const height = video.videoHeight;
    const hasDimensions = width > 0 && height > 0;
    const landscape = currentStep.mode === 'video' ? hasDimensions && width >= height : true;
    setCameraReady(true);
    setCameraLandscape(landscape);
    if (currentStep.mode === 'video' && !landscape) {
      setCameraMessage('Landscape is recommended for the selfie video. Rotate your phone if the preview is upright.');
      return;
    }
    setCameraMessage('Camera ready. Frame the evidence, then capture it.');
  };

  const moveToStep = (index: number) => {
    const next = Math.max(0, Math.min(CAPTURE_STEPS.length - 1, index));
    stopCamera();
    setCurrentStepIndex(next);
    setError('');
    setMessage('');
    setCameraMessage('Open the camera when you are ready.');
    window.setTimeout(() => wizardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };

  const moveToNextNeededStep = (capturedType: IdentityEvidenceType) => {
    const projected = new Set(uploadedTypes);
    projected.add(capturedType);
    const nextRequiredIndex = CAPTURE_STEPS.findIndex((step) => step.required && !projected.has(step.type));
    if (nextRequiredIndex >= 0) {
      moveToStep(nextRequiredIndex);
      return;
    }
    const nextOptionalIndex = CAPTURE_STEPS.findIndex((step, index) => index > currentStepIndex && !projected.has(step.type));
    if (nextOptionalIndex >= 0) moveToStep(nextOptionalIndex);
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

  useEffect(() => {
    if (!activeCase) return;
    const nextRequiredIndex = CAPTURE_STEPS.findIndex((step) => step.required && !uploadedTypes.has(step.type));
    if (nextRequiredIndex >= 0 && currentStepIndex !== nextRequiredIndex) {
      setCurrentStepIndex(nextRequiredIndex);
    }
  }, [activeCase?.id, uploadedTypes]);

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

  const startCamera = async () => {
    if (!canCapture) return;
    stopCamera();
    setError('');
    setMessage('');
    setCameraMessage('Opening camera...');
    setCameraLoading(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('This device does not expose camera capture to the app.');
      }

      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: currentStep.cameraFacing },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          aspectRatio: { ideal: 16 / 9 },
        },
        audio: currentStep.mode === 'video',
      };
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: currentStep.mode === 'video' });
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
      updateCameraReadiness();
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
      stopCamera();
      await loadStatus();
      setMessage(`${step.label} captured and logged.`);
      moveToNextNeededStep(step.type);
    } catch (err: any) {
      setError(err?.message || 'Unable to save live capture.');
    } finally {
      setUploadingType('');
    }
  };

  const capturePhoto = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    if (currentStep.mode !== 'photo') return;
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
    await uploadCapturedBlob(currentStep, blob, capturedAt);
  };

  const startRecording = async () => {
    if (currentStep.mode !== 'video') return;
    if (!streamRef.current) await startCamera();
    if (!streamRef.current) {
      setError('Camera is not ready yet. Open the camera and wait for the preview before recording.');
      return;
    }
    if (!cameraLandscape) {
      setCameraMessage('Recording is available. Rotate your phone to landscape if the preview is upright.');
    }
    if (typeof MediaRecorder === 'undefined') {
      setError('This browser does not support live video recording.');
      return;
    }

    const mimeType = supportedVideoMime();
    chunksRef.current = [];
    recordingStartedAtRef.current = new Date().toISOString();
    const recorder = new MediaRecorder(streamRef.current, mimeType ? { mimeType } : undefined);
    recorderRef.current = recorder;
    setFinalizingRecording(false);
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onerror = () => {
      setRecording(false);
      setFinalizingRecording(false);
      setError('Video recording failed on this device. Open the camera and try again.');
      setCameraMessage('Recording failed. Try again in landscape mode.');
    };
    recorder.onstop = async () => {
      const type = recorder.mimeType || mimeType || 'video/webm';
      const blob = new Blob(chunksRef.current, { type });
      chunksRef.current = [];
      setRecording(false);
      setFinalizingRecording(true);
      if (blob.size === 0) {
        setError('No video data was recorded.');
        setCameraMessage('No video was saved. Record again and wait a moment before stopping.');
        setFinalizingRecording(false);
        return;
      }
      try {
        await uploadCapturedBlob(currentStep, blob, recordingStartedAtRef.current || new Date().toISOString());
      } finally {
        recorderRef.current = null;
        setFinalizingRecording(false);
      }
    };
    recorder.start(1000);
    setRecording(true);
    setCameraMessage('Recording... hold your ID beside your face, then stop and save.');
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') {
      setFinalizingRecording(true);
      setCameraMessage('Finalizing and saving selfie video...');
      try {
        recorderRef.current.requestData();
      } catch {
        // Some Android WebView implementations do not support requestData reliably.
      }
      recorderRef.current.stop();
    }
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
                        : `${completedRequiredCount} of ${REQUIRED_STEPS.length} required checks complete.`}
                  </p>
                </div>
                <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${statusBadge(activeCase.status)}`}>
                  {activeCase.status}
                </span>
              </div>
            </div>

            {canCapture ? (
              <div ref={wizardRef} className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <Button type="button" size="icon" variant="secondary" onClick={() => moveToStep(currentStepIndex - 1)} disabled={currentStepIndex === 0} aria-label="Previous step">
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <div className="min-w-0 flex-1 text-center">
                    <p className="text-xs font-semibold uppercase text-muted-foreground">Step {currentStepIndex + 1} of {CAPTURE_STEPS.length}</p>
                    <p className="truncate text-lg font-semibold text-foreground">{currentStep.label}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{currentStep.prompt}</p>
                  </div>
                  <Button type="button" size="icon" variant="secondary" onClick={() => moveToStep(currentStepIndex + 1)} disabled={currentStepIndex === CAPTURE_STEPS.length - 1} aria-label="Next step">
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>

                <div className="overflow-hidden rounded-xl border border-border bg-black">
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    autoPlay
                    onLoadedMetadata={updateCameraReadiness}
                    onCanPlay={updateCameraReadiness}
                    className="aspect-video w-full object-contain"
                  />
                </div>
                <canvas ref={canvasRef} className="hidden" />

                <div className="rounded-xl bg-muted/30 p-3 text-sm text-muted-foreground">
                  {cameraMessage || (uploadedTypes.has(currentStep.type) ? 'This step is already captured. You can recapture it if needed.' : 'Open the camera to begin this live check.')}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button type="button" variant="secondary" onClick={startCamera} isLoading={cameraLoading}>
                    <Camera className="mr-2 h-4 w-4" /> Open Camera
                  </Button>
                  {currentStep.mode === 'photo' ? (
                    <Button type="button" onClick={capturePhoto} disabled={!cameraReady || Boolean(uploadingType)} isLoading={uploadingType === currentStep.type}>
                      {currentStep.actionLabel}
                    </Button>
                  ) : recording ? (
                    <Button type="button" variant="danger" onClick={stopRecording} isLoading={finalizingRecording} disabled={finalizingRecording}>
                      <StopCircle className="mr-2 h-4 w-4" /> Stop and Save
                    </Button>
                  ) : (
                    <Button type="button" onClick={startRecording} disabled={!canRecordVideo} isLoading={uploadingType === currentStep.type || finalizingRecording}>
                      <Video className="mr-2 h-4 w-4" /> {currentStep.actionLabel}
                    </Button>
                  )}
                </div>

                {captureSession ? (
                  <p className="text-xs text-muted-foreground">
                    Session {captureSession.captureSessionId.slice(0, 8)} expires {new Date(captureSession.expiresAt).toLocaleTimeString()}.
                  </p>
                ) : null}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {CAPTURE_STEPS.map((step, index) => {
                    const uploaded = uploadedTypes.has(step.type);
                    const active = index === currentStepIndex;
                    return (
                      <button
                        key={step.type}
                        type="button"
                        onClick={() => moveToStep(index)}
                        className={`rounded-lg border p-3 text-left text-sm transition-colors ${active ? 'border-primary bg-primary/5' : 'border-border bg-muted/20 hover:bg-muted/40'}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium text-foreground">{step.label}</span>
                          {uploaded ? <CheckCircle2 className="h-4 w-4 shrink-0 text-[#309113]" /> : null}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">{step.required ? 'Required' : 'Optional'}</p>
                      </button>
                    );
                  })}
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
