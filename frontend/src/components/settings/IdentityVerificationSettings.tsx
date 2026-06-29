'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, CheckCircle2, ChevronLeft, ChevronRight, FileCheck2, RotateCcw, StopCircle, Video, X } from 'lucide-react';

import { Button, Card } from '@/components/ui';
import { buttonVariants } from '@/components/ui/button';
import {
  identityVerification,
  type IdentityCaptureSession,
  type IdentityEvidence,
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
    type: 'ID_BACK',
    label: 'ID document back',
    mode: 'photo',
    required: true,
    cameraFacing: 'environment',
    prompt: 'Place the back of your ID inside the camera frame.',
    actionLabel: 'Capture ID back',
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
    label: 'Address verification image',
    mode: 'photo',
    required: true,
    cameraFacing: 'environment',
    prompt: 'Show your address or region proof clearly in the camera frame.',
    actionLabel: 'Capture address image',
  },
  {
    type: 'ADDRESS_VOICE_VIDEO',
    label: 'Address voice video',
    mode: 'video',
    required: true,
    cameraFacing: 'user',
    prompt: 'Hold your ID and say: "this is my address and this is my voice".',
    actionLabel: 'Record address voice video',
  },
];

const REQUIRED_STEPS = CAPTURE_STEPS.filter((step) => step.required);
const LANDSCAPE_CAPTURE_WIDTH = 1280;
const LANDSCAPE_CAPTURE_HEIGHT = 720;
const LANDSCAPE_CAPTURE_FPS = 24;
const VIDEO_MIME_OPTIONS = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8', 'video/webm'];
const VIDEO_BITS_PER_SECOND = 1_200_000;
const AUDIO_BITS_PER_SECOND = 64_000;
const MAX_VIDEO_RECORDING_MS = 12_000;
const MAX_CAPTURE_UPLOAD_BYTES = 55 * 1024 * 1024;
const CAPTURE_STAGE_CLASS = 'fixed inset-0 z-50 overflow-hidden bg-background text-foreground';
const CAPTURE_FRAME_CLASS = 'grid h-[100dvh] w-[100dvw] grid-cols-[minmax(0,1fr)_18rem] grid-rows-[auto_minmax(0,1fr)] overflow-hidden bg-background text-foreground portrait:absolute portrait:left-1/2 portrait:top-1/2 portrait:h-[100dvw] portrait:w-[100dvh] portrait:-translate-x-1/2 portrait:-translate-y-1/2 portrait:rotate-90';
const CAPTURE_MAIN_CLASS = 'col-start-1 row-start-2 flex min-h-0 flex-1 flex-col gap-3 px-4 py-3';
const CAPTURE_FOOTER_CLASS = 'col-start-2 row-start-2 min-h-0 shrink-0 overflow-y-auto border-l border-border bg-background px-4 pb-3 pt-3';
const CAPTURE_ACTION_GRID_CLASS = 'mx-auto grid max-w-4xl grid-cols-1 gap-2';
const CAPTURE_CANVAS_CLASS = 'absolute inset-0 h-full w-full object-cover';
const EVIDENCE_EDITABLE_CASE_STATUSES = new Set(['DRAFT', 'PENDING', 'REJECTED']);
const SUBMITTABLE_CASE_STATUSES = new Set(['DRAFT', 'REJECTED']);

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
  if (mimeType.includes('quicktime')) return 'mov';
  if (mimeType.includes('3gpp')) return '3gp';
  if (mimeType.includes('matroska')) return 'mkv';
  if (mimeType.includes('webm')) return 'webm';
  return 'bin';
}

function captureMimeFor(step: CaptureStep, blob: Blob) {
  if (blob.type) return blob.type;
  return step.mode === 'photo' ? 'image/jpeg' : 'video/webm';
}

function captureFileFor(step: CaptureStep, blob: Blob, fileName: string) {
  const mimeType = captureMimeFor(step, blob);
  if (typeof File === 'undefined') return new Blob([blob], { type: mimeType });
  return new File([blob], fileName, { type: mimeType });
}
export function IdentityVerificationSettings({ fullScreen = false }: { fullScreen?: boolean } = {}) {
  const [summary, setSummary] = useState<IdentityVerificationSummary | null>(null);
  const [captureSession, setCaptureSession] = useState<IdentityCaptureSession | null>(null);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraMessage, setCameraMessage] = useState('');
  const [captureOverlayOpen, setCaptureOverlayOpen] = useState(false);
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
  const recordingTimeoutRef = useRef<number | null>(null);
  const captureAnimationFrameRef = useRef<number | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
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
  const canCapture = Boolean(activeCase && EVIDENCE_EDITABLE_CASE_STATUSES.has(activeCase.status) && userStatus !== 'APPROVED');
  const canSubmitCase = Boolean(activeCase && SUBMITTABLE_CASE_STATUSES.has(activeCase.status) && userStatus !== 'APPROVED');
  const canRecordVideo = cameraReady && !finalizingRecording && !uploadingType;

  const stopLandscapeCaptureLoop = () => {
    if (captureAnimationFrameRef.current !== null) {
      window.cancelAnimationFrame(captureAnimationFrameRef.current);
      captureAnimationFrameRef.current = null;
    }
    recordingStreamRef.current?.getVideoTracks().forEach((track) => track.stop());
    recordingStreamRef.current = null;
  };

  const stopCamera = () => {
    if (recordingTimeoutRef.current !== null) {
      window.clearTimeout(recordingTimeoutRef.current);
      recordingTimeoutRef.current = null;
    }
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    stopLandscapeCaptureLoop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraReady(false);
    setCameraMessage('');
    setFinalizingRecording(false);
    setRecording(false);
  };

  const updateCameraReadiness = () => {
    const video = videoRef.current;
    if (!video || !streamRef.current) return;
    const width = video.videoWidth;
    const height = video.videoHeight;
    const hasDimensions = width > 0 && height > 0;
    setCameraReady(true);
    if (currentStep.mode === 'video' && hasDimensions && height > width) {
      setCameraMessage('Camera ready. The saved video will use the landscape review frame below.');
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
      return true;
    }
    const nextOptionalIndex = CAPTURE_STEPS.findIndex((step, index) => index > currentStepIndex && !projected.has(step.type));
    if (nextOptionalIndex >= 0) {
      moveToStep(nextOptionalIndex);
      return true;
    }
    return false;
  };

  const loadStatus = async (options: { showLoading?: boolean } = {}) => {
    const showLoading = options.showLoading ?? true;
    setError('');
    if (showLoading) setLoading(true);
    try {
      const response = await identityVerification.status();
      setSummary(response.data);
    } catch (err: any) {
      setError(err?.message || 'Unable to load identity verification status.');
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const mergeCapturedEvidence = (evidence: IdentityEvidence) => {
    setSummary((current) => {
      if (!current?.activeCase) return current;
      const existingEvidence = current.activeCase.evidence ?? [];
      const nextEvidence = [
        ...existingEvidence.filter((item) => item.type !== evidence.type),
        evidence,
      ].sort((a, b) => Date.parse(a.uploadedAt) - Date.parse(b.uploadedAt));

      return {
        ...current,
        activeCase: {
          ...current.activeCase,
          evidence: nextEvidence,
        },
      };
    });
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
      await loadStatus({ showLoading: false });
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
      startLandscapeCaptureLoop();
    } catch (err: any) {
      stopCamera();
      const name = err?.name ? `${err.name}: ` : '';
      setError(`${name}${err?.message || 'Unable to open the camera.'}`);
      setCameraMessage('Camera did not start. Check app camera permissions and try again.');
    } finally {
      setCameraLoading(false);
    }
  };

  useEffect(() => {
    if (!(captureOverlayOpen || fullScreen) || !canCapture) return;
    const timer = window.setTimeout(() => {
      void startCamera();
    }, 75);
    return () => window.clearTimeout(timer);
  }, [captureOverlayOpen, fullScreen, canCapture, currentStepIndex]);

  const openCaptureOverlay = () => {
    if (!canCapture || recording || finalizingRecording || uploadingType) return;
    setError('');
    setMessage('');
    setCameraMessage('Opening camera...');
    setCaptureOverlayOpen(true);
  };

  const redoCapture = (type: IdentityEvidenceType | string) => {
    const stepIndex = CAPTURE_STEPS.findIndex((step) => step.type === type);
    if (stepIndex < 0 || !canCapture || recording || finalizingRecording || uploadingType) return;
    stopCamera();
    setCurrentStepIndex(stepIndex);
    setError('');
    setMessage('Redo this live capture. The new capture will replace the existing one for clerk review.');
    setCameraMessage('Opening camera...');
    setCaptureOverlayOpen(true);
  };

  const closeCaptureOverlay = () => {
    if (recording || finalizingRecording || uploadingType) return;
    stopCamera();
    setCaptureOverlayOpen(false);
    setCameraMessage('');
  };

  const paintLandscapeFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return false;
    const videoWidth = video.videoWidth || LANDSCAPE_CAPTURE_WIDTH;
    const videoHeight = video.videoHeight || LANDSCAPE_CAPTURE_HEIGHT;
    if (videoWidth <= 0 || videoHeight <= 0) return false;

    if (canvas.width !== LANDSCAPE_CAPTURE_WIDTH) canvas.width = LANDSCAPE_CAPTURE_WIDTH;
    if (canvas.height !== LANDSCAPE_CAPTURE_HEIGHT) canvas.height = LANDSCAPE_CAPTURE_HEIGHT;

    const context = canvas.getContext('2d');
    if (!context) return false;

    context.fillStyle = '#000000';
    context.fillRect(0, 0, canvas.width, canvas.height);

    const scale = Math.max(canvas.width / videoWidth, canvas.height / videoHeight);
    const drawWidth = videoWidth * scale;
    const drawHeight = videoHeight * scale;
    const offsetX = (canvas.width - drawWidth) / 2;
    const offsetY = (canvas.height - drawHeight) / 2;
    context.drawImage(video, offsetX, offsetY, drawWidth, drawHeight);
    return true;
  };

  const startLandscapeCaptureLoop = () => {
    if (captureAnimationFrameRef.current !== null) {
      window.cancelAnimationFrame(captureAnimationFrameRef.current);
      captureAnimationFrameRef.current = null;
    }
    const draw = () => {
      paintLandscapeFrame();
      captureAnimationFrameRef.current = window.requestAnimationFrame(draw);
    };
    draw();
  };

  const buildRecordingStream = () => {
    const canvas = canvasRef.current;
    const sourceStream = streamRef.current;
    const captureStream = canvas?.captureStream?.(LANDSCAPE_CAPTURE_FPS);
    if (captureStream && captureStream.getVideoTracks().length > 0 && sourceStream) {
      sourceStream.getAudioTracks().forEach((track) => captureStream.addTrack(track));
      recordingStreamRef.current = captureStream;
      startLandscapeCaptureLoop();
      return captureStream;
    }

    if (sourceStream?.getVideoTracks().length) {
      setCameraMessage('Recording native camera video. Keep the phone steady in the landscape frame.');
      return sourceStream;
    }

    return sourceStream;
  };
  const uploadCapturedBlob = async (step: CaptureStep, blob: Blob, capturedAt: string) => {
    if (!activeCase) return;
    const session = await ensureCaptureSession();
    if (!session) return;

    setUploadingType(step.type);
    setError('');
    setMessage('');
    try {
      const mimeType = captureMimeFor(step, blob);
      const ext = step.mode === 'photo' ? 'jpg' : extensionForMime(mimeType);
      const fileName = `${step.type.toLowerCase()}-${Date.now()}.${ext}`;
      const evidenceFile = captureFileFor(step, blob, fileName);
      const response = await identityVerification.uploadEvidence(activeCase.id, step.type, evidenceFile, {
        captureSessionToken: session.token,
        clientCapturedAt: capturedAt,
        captureStep: step.type,
        clientTimezoneOffsetMinutes: new Date().getTimezoneOffset(),
        fileName,
      });
      stopCamera();
      mergeCapturedEvidence(response.data);
      setMessage(`${step.label} captured and logged.`);
      const advanced = moveToNextNeededStep(step.type);
      if (!advanced && !fullScreen) setCaptureOverlayOpen(false);
      void loadStatus({ showLoading: false });
    } catch (err: any) {
      setError(err?.message || 'Unable to save live capture.');
    } finally {
      setUploadingType('');
    }
  };

  const capturePhoto = async () => {
    if (!canvasRef.current) return;
    if (currentStep.mode !== 'photo') return;
    if (!paintLandscapeFrame()) {
      setError('Unable to capture still image from camera.');
      return;
    }
    const capturedAt = new Date().toISOString();
    const blob = await new Promise<Blob | null>((resolve) => canvasRef.current?.toBlob(resolve, 'image/jpeg', 0.92));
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
    if (typeof MediaRecorder === 'undefined') {
      setError('This browser does not support live video recording.');
      return;
    }

    const mimeType = supportedVideoMime();
    chunksRef.current = [];
    recordingStartedAtRef.current = new Date().toISOString();
    const recordingStream = buildRecordingStream();
    if (!recordingStream) {
      setError('Camera is not ready yet. Open the camera and wait for the preview before recording.');
      return;
    }
    const recorderOptions: MediaRecorderOptions = {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: VIDEO_BITS_PER_SECOND,
      audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
    };
    const recorder = new MediaRecorder(recordingStream, recorderOptions);
    recorderRef.current = recorder;
    setFinalizingRecording(false);
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onerror = () => {
      setRecording(false);
      setFinalizingRecording(false);
      setError('Video recording failed on this device. Open the camera and try again.');
      stopLandscapeCaptureLoop();
      setCameraMessage('Recording failed. Open the camera and try again.');
    };
    recorder.onstop = async () => {
      const type = recorder.mimeType || mimeType || 'video/webm';
      const blob = new Blob(chunksRef.current, { type });
      chunksRef.current = [];
      setRecording(false);
      stopLandscapeCaptureLoop();
      setFinalizingRecording(true);
      if (blob.size === 0) {
        setError('No video data was recorded.');
        setCameraMessage('No video was saved. Record again and wait a moment before stopping.');
        setFinalizingRecording(false);
        return;
      }
      if (blob.size > MAX_CAPTURE_UPLOAD_BYTES) {
        setError('Video is too large to upload. Record a shorter clip and try again.');
        setCameraMessage('Video was too large. Keep the clip short and record again.');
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
    recordingTimeoutRef.current = window.setTimeout(() => {
      if (recorderRef.current?.state === 'recording') stopRecording();
    }, MAX_VIDEO_RECORDING_MS);
    setRecording(true);
    setCameraMessage('Recording... hold your ID beside your face inside the landscape frame.');
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') {
      if (recordingTimeoutRef.current !== null) {
        window.clearTimeout(recordingTimeoutRef.current);
        recordingTimeoutRef.current = null;
      }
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
      await loadStatus({ showLoading: false });
      setMessage('Identity verification submitted for review.');
    } catch (err: any) {
      setError(err?.message || 'Unable to submit identity verification.');
    } finally {
      setLoading(false);
    }
  };

  if (fullScreen) {
    if (loading && !summary) {
      return (
        <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4 text-foreground">
          <div className="text-center text-sm text-muted-foreground">Loading identity verification...</div>
        </div>
      );
    }

    if (!activeCase && userStatus !== 'APPROVED') {
      return (
        <div className="flex min-h-[100dvh] flex-col bg-background px-4 py-6 text-foreground">
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5">
            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground">Identity Verification</p>
              <h1 className="mt-2 text-2xl font-semibold text-foreground">Start live identity capture</h1>
              <p className="mt-2 text-sm text-muted-foreground">Your camera will open in a dedicated live capture screen for clerk review.</p>
            </div>
            {error ? <p className="rounded-lg bg-red-100 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">{error}</p> : null}
            <Button type="button" onClick={startCase} isLoading={loading} className="w-full">
              Start Identity Verification
            </Button>
          </div>
        </div>
      );
    }

    if (userStatus === 'APPROVED') {
      return (
        <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4 text-foreground">
          <div className="max-w-md text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#309113]" />
            <h1 className="mt-4 text-xl font-semibold">Identity verified</h1>
            <p className="mt-2 text-sm text-muted-foreground">Your account is approved for civic actions.</p>
          </div>
        </div>
      );
    }

    if (activeCase?.status === 'PENDING') {
      return (
        <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4 text-foreground">
          <div className="max-w-md text-center">
            <img src="/users/clerkbot.png" alt="Clerk avatar" className="mx-auto h-16 w-16 rounded-full border border-border object-cover" />
            <h1 className="mt-4 text-xl font-semibold">Submitted for review</h1>
            <p className="mt-2 text-sm text-muted-foreground">A clerk will review your submission ASAP. Please continue to explore while it is under review. You will receive an email shortly pending clerk approval. If there is an issue, you will receive an email with an explanation.</p>
            <Link href="/feed/explore" className={buttonVariants({ className: 'mt-5 w-full' })}>
              Explore
            </Link>
          </div>
        </div>
      );
    }

    return (
      <div className={CAPTURE_STAGE_CLASS}>
        <div className={CAPTURE_FRAME_CLASS}>
          <header className="col-span-2 flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
            <Button type="button" size="icon" variant="ghost" onClick={() => moveToStep(currentStepIndex - 1)} disabled={currentStepIndex === 0 || recording || finalizingRecording || Boolean(uploadingType)} aria-label="Previous step">
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0 flex-1 text-center">
              <p className="text-xs font-semibold uppercase text-muted-foreground">Step {currentStepIndex + 1} of {CAPTURE_STEPS.length}</p>
              <h1 className="truncate text-base font-semibold text-foreground">{currentStep.label}</h1>
            </div>
            <span className="w-9 text-right text-xs font-semibold text-muted-foreground">
              {uploadedTypes.has(currentStep.type) ? 'Done' : currentStep.required ? 'Req' : 'Opt'}
            </span>
          </header>

          <main className={CAPTURE_MAIN_CLASS}>
            <div className="shrink-0 text-center">
              <p className="text-sm text-muted-foreground">{currentStep.prompt}</p>
            </div>
            {message ? <p className="shrink-0 rounded-lg bg-[#DBFFE7] p-2 text-center text-sm text-[#309113]">{message}</p> : null}
            {error ? <p className="shrink-0 rounded-lg bg-red-100 p-2 text-center text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">{error}</p> : null}
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <div className="relative aspect-video w-full max-w-4xl overflow-hidden rounded-lg border border-border bg-black shadow-sm">
                <video ref={videoRef} muted playsInline autoPlay onLoadedMetadata={updateCameraReadiness} onCanPlay={updateCameraReadiness} className="absolute inset-0 h-full w-full object-cover" />
                <canvas ref={canvasRef} className={CAPTURE_CANVAS_CLASS} />
                {!cameraReady ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-black text-sm text-white/80">
                    {cameraLoading ? 'Opening camera...' : 'Camera preview'}
                  </div>
                ) : null}
                {recording ? <div className="absolute left-3 top-3 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white">REC</div> : null}
              </div>
            </div>
            <div className="shrink-0 rounded-lg bg-muted/40 px-3 py-2 text-center text-sm text-muted-foreground">
              {cameraMessage || 'Keep the evidence inside the landscape frame.'}
            </div>
          </main>

          <footer className={CAPTURE_FOOTER_CLASS}>
            <div className={CAPTURE_ACTION_GRID_CLASS}>
              <Button type="button" variant="secondary" onClick={() => moveToStep(currentStepIndex - 1)} disabled={currentStepIndex === 0 || recording || finalizingRecording || Boolean(uploadingType)}>
                <ChevronLeft className="mr-2 h-4 w-4" /> Previous
              </Button>
              <Button type="button" variant="secondary" onClick={() => moveToStep(currentStepIndex + 1)} disabled={currentStepIndex === CAPTURE_STEPS.length - 1 || recording || finalizingRecording || Boolean(uploadingType)}>
                Next <ChevronRight className="ml-2 h-4 w-4" />
              </Button>
              <Button type="button" variant="secondary" onClick={startCamera} isLoading={cameraLoading} disabled={recording || finalizingRecording || Boolean(uploadingType)}>
                <Camera className="mr-2 h-4 w-4" /> Restart camera
              </Button>
              {currentStep.mode === 'photo' ? (
                <Button type="button" onClick={capturePhoto} disabled={!cameraReady || Boolean(uploadingType)} isLoading={uploadingType === currentStep.type}>{currentStep.actionLabel}</Button>
              ) : recording ? (
                <Button type="button" variant="danger" onClick={stopRecording} isLoading={finalizingRecording} disabled={finalizingRecording}>
                  <StopCircle className="mr-2 h-4 w-4" /> Stop and Save
                </Button>
              ) : (
                <Button type="button" onClick={startRecording} disabled={!canRecordVideo} isLoading={uploadingType === currentStep.type || finalizingRecording}>
                  <Video className="mr-2 h-4 w-4" /> {currentStep.actionLabel}
                </Button>
              )}
              <Button type="button" onClick={submitCase} disabled={!requiredComplete || recording || finalizingRecording || Boolean(uploadingType)} isLoading={loading}>
                Submit for Review
              </Button>
            </div>
          </footer>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Identity Verification</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Complete the live camera checks for clerk review before civic actions unlock.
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

                <div className="rounded-xl bg-muted/30 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {uploadedTypes.has(currentStep.type) ? 'Captured' : 'Ready for live capture'}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {currentStep.mode === 'video'
                          ? 'The camera opens in a dedicated landscape review frame.'
                          : 'The camera opens in a dedicated review frame for a live still image.'}
                      </p>
                    </div>
                    <Button type="button" onClick={openCaptureOverlay} disabled={!canCapture}>
                      <Camera className="mr-2 h-4 w-4" /> {uploadedTypes.has(currentStep.type) ? 'Redo capture' : 'Continue live capture'}
                    </Button>
                  </div>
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
                  {activeCase.evidence.map((item) => {
                    const step = CAPTURE_STEPS.find((entry) => entry.type === item.type);
                    return (
                      <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-card p-3">
                        <div className="min-w-0">
                          <p className="font-medium text-foreground">{step?.label || item.type}</p>
                          <p>{Math.round(item.sizeBytes / 1024)} KB - {item.scanStatus}</p>
                        </div>
                        {step ? (
                          <Button type="button" size="sm" variant="secondary" onClick={() => redoCapture(item.type)} disabled={!canCapture || recording || finalizingRecording || Boolean(uploadingType)}>
                            <RotateCcw className="mr-2 h-4 w-4" /> Redo
                          </Button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {canSubmitCase ? (
              <div className="flex justify-end">
                <Button type="button" onClick={submitCase} disabled={!requiredComplete} isLoading={loading}>
                  Submit for Review
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Card>
      {captureOverlayOpen && canCapture ? (
        <div className={CAPTURE_STAGE_CLASS}>
          <div className={CAPTURE_FRAME_CLASS}>
            <header className="col-span-2 flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
              <Button type="button" size="icon" variant="ghost" onClick={closeCaptureOverlay} disabled={recording || finalizingRecording || Boolean(uploadingType)} aria-label="Close capture">
                <X className="h-5 w-5" />
              </Button>
              <div className="min-w-0 flex-1 text-center">
                <p className="text-xs font-semibold uppercase text-muted-foreground">Step {currentStepIndex + 1} of {CAPTURE_STEPS.length}</p>
                <h3 className="truncate text-base font-semibold text-foreground">{currentStep.label}</h3>
              </div>
              <span className="w-9 text-right text-xs font-semibold text-muted-foreground">
                {uploadedTypes.has(currentStep.type) ? 'Done' : currentStep.required ? 'Req' : 'Opt'}
              </span>
            </header>

            <main className={CAPTURE_MAIN_CLASS}>
              <div className="shrink-0 text-center">
                <p className="text-sm text-muted-foreground">{currentStep.prompt}</p>
              </div>

              <div className="flex min-h-0 flex-1 items-center justify-center">
                <div className="relative aspect-video w-full max-w-4xl overflow-hidden rounded-lg border border-border bg-black shadow-sm">
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    autoPlay
                    onLoadedMetadata={updateCameraReadiness}
                    onCanPlay={updateCameraReadiness}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <canvas ref={canvasRef} className={CAPTURE_CANVAS_CLASS} />
                  {!cameraReady ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-black text-sm text-white/80">
                      {cameraLoading ? 'Opening camera...' : 'Camera preview'}
                    </div>
                  ) : null}
                  {recording ? (
                    <div className="absolute left-3 top-3 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white">
                      REC
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="shrink-0 rounded-lg bg-muted/40 px-3 py-2 text-center text-sm text-muted-foreground">
                {cameraMessage || 'Keep the evidence inside the landscape frame.'}
              </div>
            </main>

            <footer className={CAPTURE_FOOTER_CLASS}>
              <div className={CAPTURE_ACTION_GRID_CLASS}>
                <Button type="button" variant="secondary" onClick={() => moveToStep(currentStepIndex - 1)} disabled={currentStepIndex === 0 || recording || finalizingRecording || Boolean(uploadingType)}>
                  <ChevronLeft className="mr-2 h-4 w-4" /> Previous
                </Button>
                <Button type="button" variant="secondary" onClick={() => moveToStep(currentStepIndex + 1)} disabled={currentStepIndex === CAPTURE_STEPS.length - 1 || recording || finalizingRecording || Boolean(uploadingType)}>
                  Next <ChevronRight className="ml-2 h-4 w-4" />
                </Button>
                <Button type="button" variant="secondary" onClick={startCamera} isLoading={cameraLoading} disabled={recording || finalizingRecording || Boolean(uploadingType)}>
                  <Camera className="mr-2 h-4 w-4" /> Restart camera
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
            </footer>
          </div>
        </div>
      ) : null}
    </div>
  );
}
