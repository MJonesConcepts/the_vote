'use client';

import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { clsx } from 'clsx';
import { io, type Socket } from 'socket.io-client';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  TrackLoop,
  VideoTrack,
  useLocalParticipant,
  useParticipants,
  useTracks,
} from '@livekit/components-react';
import { isTrackReference } from '@livekit/components-core';
import { Room, Track } from 'livekit-client';
import {
  MessageCircle,
  Menu,
  Send,
  Search,
  MoreVertical,
  Phone,
  Video,
  ArrowLeft,
  ImageIcon,
  Camera,
  Mic,
  MicOff,
  VideoOff,
  ScreenShare,
  ScreenShareOff,
  Maximize2,
  Minimize2,
  PhoneOff,
  UserPlus,
  Users,
  X,
  Paperclip,
  Smile,
  Check,
  CheckCheck,
} from 'lucide-react';
import { formatDistanceToNow, format, isToday, isYesterday } from 'date-fns';

import { Card, Button, Avatar } from '@/components/ui';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import ImageGroup from '@/components/media/ImageGroup';
import {
  API_URL,
  ApiError,
  getToken,
  memos as memoApi,
  posts,
  videos,
  users,
  type Conversation,
  type Memo,
  type MemoGroup,
  type MemoType,
  type MemoContact,
  type Video as VideoItem,
  type User,
} from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { showToast } from '@/lib/toast';
import { useAppTheme } from '@/lib/appTheme';

type Attachment = {
  id: string;
  file: File;
  kind: 'image' | 'video' | 'audio' | 'camera' | 'file';
};

type CallSession = {
  url: string;
  token: string;
  roomId: string;
};

const CALL_MEDIA_PROMPT_SEEN_KEY = 'iswi_call_media_prompt_seen';

const normalizeCallSession = (data: any): CallSession | null => {
  if (!data) return null;
  const token = data.token || data.jwt;
  const rawUrl = String(data.url || '').trim();
  let url = rawUrl;
  if (url && !url.includes('://')) {
    url = `wss://${url.replace(/^\/+/, '')}`;
  }
  if (url.startsWith('https://')) {
    url = `wss://${url.slice('https://'.length)}`;
  } else if (url.startsWith('http://')) {
    url = `ws://${url.slice('http://'.length)}`;
  }
  const roomId = data.roomId || data.room_id || data.room || '';
  if (!token || !url || (!url.startsWith('ws://') && !url.startsWith('wss://'))) return null;
  return { url, token, roomId };
};

type ParticipantInfo = {
  name: string;
  avatar?: string | null;
  userId?: string | null;
  isLocal: boolean;
};

const CallStage = ({
  mode,
  resolveParticipant,
}: {
  mode: 'voice' | 'video';
  resolveParticipant: (identity?: string | null, isLocal?: boolean) => ParticipantInfo;
}) => {
  const tracks = useTracks(
    [Track.Source.Camera, Track.Source.ScreenShare],
    { onlySubscribed: false }
  );
  const participants = useParticipants();
  const { localParticipant } = useLocalParticipant();
  const trackRefs = tracks.filter(isTrackReference).filter((t) => t.participant);

  const remoteTracks = trackRefs.filter(t => t.participant.identity !== localParticipant?.identity);
  const localTracks  = trackRefs.filter(t => t.participant.identity === localParticipant?.identity);
  const primaryRemote = remoteTracks[0] ?? null;
  const localTrack    = localTracks[0] ?? null;

  // ── Voice mode ────────────────────────────────────────────────────────────
  if (mode === 'voice') {
    return (
      <div className="h-full w-full flex items-center justify-center">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full max-w-4xl px-6">
          {participants.map((participant) => {
            const isLocal = participant.identity === localParticipant?.identity;
            const info = resolveParticipant(participant.identity, isLocal);
            return (
              <div
                key={participant.identity}
                className="bg-[hsl(165,25%,12%)] border border-[hsl(165,25%,18%)] rounded-2xl p-6 text-center"
              >
                <Avatar
                  userId={info.userId ?? null}
                  src={info.avatar ?? undefined}
                  name={info.name}
                  size="lg"
                  className="mx-auto"
                />
                <div className="mt-3 text-sm text-[hsl(152,81%,96%)]">
                  {isLocal ? 'You' : info.name}
                </div>
              </div>
            );
          })}
          {participants.length === 0 && (
            <div className="col-span-full flex items-center justify-center text-[hsl(149,45%,60%)] text-sm py-16">
              Waiting for others to join…
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Video mode — PiP layout ───────────────────────────────────────────────
  return (
    <div className="relative h-full w-full bg-black">
      {/* Remote participant — full view */}
      {primaryRemote ? (
        <VideoTrack
          participant={primaryRemote.participant}
          publication={primaryRemote.publication}
          source={primaryRemote.source}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-[hsl(149,45%,60%)] text-sm">
          Waiting for others to join…
        </div>
      )}

      {/* Additional remote thumbnails (3+ participants) */}
      {remoteTracks.length > 1 && (
        <div className="absolute top-3 left-3 flex flex-col gap-2">
          {remoteTracks.slice(1).map(trackRef => (
            <div
              key={trackRef.publication?.trackSid ?? trackRef.participant.identity}
              className="w-24 h-16 rounded-lg overflow-hidden border border-[hsl(165,25%,18%)] bg-black shadow-lg"
            >
              <VideoTrack
                participant={trackRef.participant}
                publication={trackRef.publication}
                source={trackRef.source}
                className="h-full w-full object-cover"
              />
            </div>
          ))}
        </div>
      )}

      {/* Local user — PiP overlay, bottom-right */}
      {localTrack && (
        <div className="absolute bottom-20 right-4 w-28 h-20 sm:w-36 sm:h-24 rounded-xl overflow-hidden border-2 border-[hsl(165,25%,22%)] shadow-xl bg-black">
          <VideoTrack
            participant={localTrack.participant}
            publication={localTrack.publication}
            source={localTrack.source}
            className="h-full w-full object-cover"
          />
        </div>
      )}
    </div>
  );
};

export default function MemosPage() {
  const { user: currentUser, isAuthenticated } = useAuthStore();
  const { theme } = useAppTheme();
  const isDark = theme === 'dark';
  const patternBgStyle = useMemo(() => {
    const wash = isDark
      ? 'linear-gradient(rgba(0,0,0,0.85), rgba(0,0,0,0.85))'
      : 'linear-gradient(rgba(255,255,255,0.85), rgba(255,255,255,0.85))';
    return {
      backgroundImage: `${wash}, url('/patterns/color_pattern.png')`,
      backgroundRepeat: 'repeat',
      backgroundSize: '180px',
      // Ensure the pattern scrolls with the content inside this scroll container.
      backgroundAttachment: 'local',
    } as const;
  }, [isDark]);
  const [userParam, setUserParam] = useState('');
  const [callParam, setCallParam] = useState('');

  // Read URL params on the client to avoid static export failures.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    setUserParam(sp.get('user') || '');
    setCallParam(sp.get('call') || '');
  }, []);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('lastMemoConversationId');
  });
  const [activePanel, setActivePanel] = useState<'messages' | 'calls' | 'status' | 'groups'>(
    'messages'
  );
  const [groups, setGroups] = useState<MemoGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [groupMemos, setGroupMemos] = useState<Memo[]>([]);
  const [isGroupsLoading, setIsGroupsLoading] = useState(false);
  const [isGroupMemosLoading, setIsGroupMemosLoading] = useState(false);
  const [groupMemosError, setGroupMemosError] = useState('');
  const [memos, setMemos] = useState<Memo[]>([]);
  const [repostVideos, setRepostVideos] = useState<Record<string, VideoItem>>({});
  const [newMemo, setNewMemo] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);

  const [isMemosLoading, setIsMemosLoading] = useState(false);
  const [memosError, setMemosError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [associates, setAssociates] = useState<User[]>([]);
  const [isAssociatesLoading, setIsAssociatesLoading] = useState(false);
  const [externalContacts, setExternalContacts] = useState<MemoContact[]>([]);
  const [isContactsLoading, setIsContactsLoading] = useState(false);
  const [isContactDialogOpen, setIsContactDialogOpen] = useState(false);
  const [isContactSaving, setIsContactSaving] = useState(false);
  const [contactError, setContactError] = useState('');
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    phone: '',
    label: '',
  });
  const [memoSearchQuery, setMemoSearchQuery] = useState('');
  const [isOtherTyping, setIsOtherTyping] = useState(false);
  const [showMobileChat, setShowMobileChat] = useState(false);
  const [mobileMemoMenuOpen, setMobileMemoMenuOpen] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [sharePreview, setSharePreview] = useState<string | null>(null);
  const [shareFileName, setShareFileName] = useState<string | null>(null);
  const [contactFilter, setContactFilter] = useState<'all' | 'associates' | 'others'>('all');
  const [isCallOpen, setIsCallOpen] = useState(false);
  const [isCallFullscreen, setIsCallFullscreen] = useState(false);
  const [callMode, setCallMode] = useState<'voice' | 'video'>('video');
  const [callSession, setCallSession] = useState<CallSession | null>(null);
  const [activeCallConversationId, setActiveCallConversationId] = useState<string | null>(null);
  const activeCallConversationIdRef = useRef<string | null>(null);
  const [callRoomInstance, setCallRoomInstance] = useState<Room | null>(null);
  const [callConnectEnabled, setCallConnectEnabled] = useState(true);
  const [showMediaPermissionPrompt, setShowMediaPermissionPrompt] = useState(false);
  const [isRequestingMediaPermission, setIsRequestingMediaPermission] = useState(false);
  const [mediaPermissionError, setMediaPermissionError] = useState<string | null>(null);
  const [callRuntimeError, setCallRuntimeError] = useState<string | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isCallAuthLoading, setIsCallAuthLoading] = useState(false);
  const [callAuthError, setCallAuthError] = useState<string | null>(null);
  const [isAudioUnlocked, setIsAudioUnlocked] = useState(false);
  const [callSoundEnabled, setCallSoundEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('callSoundEnabled') === 'true';
    } catch {
      return false;
    }
  });
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >('unsupported');
  const [callBannerMessage, setCallBannerMessage] = useState<string | null>(null);
  const [incomingCall, setIncomingCall] = useState<{
    conversationId: string;
    fromUserId: string;
    mode: 'voice' | 'video';
    createdAt: string;
  } | null>(null);
  const [suppressIncomingCallCard, setSuppressIncomingCallCard] = useState(false);
  const incomingCallRef = useRef<{
    conversationId: string;
    fromUserId: string;
    mode: 'voice' | 'video';
    createdAt: string;
  } | null>(null);
  const [incomingCaller, setIncomingCaller] = useState<User | null>(null);
  const [isCallPickerOpen, setIsCallPickerOpen] = useState(false);
  const [pendingCallMode, setPendingCallMode] = useState<'voice' | 'video'>('video');
  const [isNetworkCallOpen, setIsNetworkCallOpen] = useState(false);
  const [networkMatrixId, setNetworkMatrixId] = useState('');
  const [isNetworkCallLoading, setIsNetworkCallLoading] = useState(false);
  const [postDraft, setPostDraft] = useState('');
  const [postError, setPostError] = useState('');
  const [isPosting, setIsPosting] = useState(false);
  const isProbablyMobile = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent || '';
    return /Android|iPhone|iPad|iPod/i.test(ua) || window.innerWidth < 768;
  }, []);
  const resolveDisplayName = (u?: User | null) =>
    u?.role === 'SUPERUSER' ? "Clerk's Office" : u?.displayName || 'User';
  const resolveUserIdFromIdentity = (identity?: string | null) => {
    if (!identity) return null;
    const localPart = identity.split(':')[0]?.replace('@', '');
    if (!localPart) return null;
    if (localPart.startsWith('iswi_')) {
      return localPart.replace('iswi_', '');
    }
    return null;
  };

  const primeCallSound = async () => {
    try {
      const audio = ringAudioRef.current;
      const outgoingAudio = ringOutgoingAudioRef.current;
      if (!audio && !outgoingAudio) return false;
      const primeOne = async (element: HTMLAudioElement | null) => {
        if (!element) return;
        const previousVolume = element.volume;
        element.volume = 0;
        element.muted = false;
        await element.play();
        element.pause();
        element.currentTime = 0;
        element.volume = previousVolume;
      };
      await primeOne(audio);
      await primeOne(outgoingAudio);
      setIsAudioUnlocked(true);
      return true;
    } catch {
      setIsAudioUnlocked(false);
      return false;
    }
  };

  const playGavelKnock = async () => {
    try {
      const audio = ringAudioRef.current;
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
        audio.volume = 1;
        audio.muted = false;
        await audio.play();
        setIsAudioUnlocked(true);
        return;
      }
      if (!ringAudioContextRef.current) {
        ringAudioContextRef.current = new AudioContext();
      }
      const ctx = ringAudioContextRef.current;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      setIsAudioUnlocked(ctx.state === 'running');
      if (ctx.state !== 'running') return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 440;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {
      setIsAudioUnlocked(false);
    }
  };

  const testCallSound = async (notifyOnFailure = false) => {
    try {
      await playGavelKnock();
    } catch {
      if (notifyOnFailure) {
        showToast('Unable to play call sound. Check site audio permissions.');
      }
    }
  };

  const enableCallSounds = async () => {
    setCallSoundEnabled(true);
    try {
      window.localStorage.setItem('callSoundEnabled', 'true');
    } catch {
      // ignore storage failures
    }
    await primeCallSound();
    await testCallSound(true);
  };

  const stopRingPulse = () => {
    if (ringIntervalRef.current) {
      window.clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    const audio = ringAudioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    const outgoingAudio = ringOutgoingAudioRef.current;
    if (outgoingAudio) {
      outgoingAudio.pause();
      outgoingAudio.currentTime = 0;
    }
    if (ringAudioContextRef.current) {
      ringAudioContextRef.current.close().catch(() => undefined);
      ringAudioContextRef.current = null;
    }
  };

  const hasSeenCallMediaPrompt = () => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(CALL_MEDIA_PROMPT_SEEN_KEY) === 'true';
    } catch {
      return false;
    }
  };

  const markCallMediaPromptSeen = () => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(CALL_MEDIA_PROMPT_SEEN_KEY, 'true');
    } catch {
      // ignore storage failures
    }
  };

  const startRingPulse = async (tone: 'incoming' | 'outgoing' = 'incoming') => {
    if (!callSoundEnabled) return;
    const audio = tone === 'outgoing' ? ringOutgoingAudioRef.current : ringAudioRef.current;
    if (audio) {
      audio.loop = false;
      audio.muted = false;
      audio.volume = tone === 'outgoing' ? 0.55 : 1;
      const playOnce = async () => {
        try {
          audio.pause();
          audio.currentTime = 0;
          await audio.play();
        } catch {
          // ignore
        }
      };
      await playOnce();
      if (!ringIntervalRef.current) {
        ringIntervalRef.current = window.setInterval(playOnce, 3000);
      }
      return;
    }
    await playGavelKnock();
    if (!ringIntervalRef.current) {
      ringIntervalRef.current = window.setInterval(() => {
        void playGavelKnock();
      }, 3000);
    }
  };

  const requestCallNotifications = async () => {
    if (typeof window === 'undefined') return;
    if (!('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
    } catch {
      setNotificationPermission('denied');
    }
  };

  const disableCallSounds = () => {
    setCallSoundEnabled(false);
    setIsAudioUnlocked(false);
    try {
      window.localStorage.setItem('callSoundEnabled', 'false');
    } catch {
      // ignore storage failures
    }
  };
  const resolveMatrixUserId = (identity?: string | null) => {
    if (!identity) return null;
    const parts = identity.split(':');
    if (parts.length < 2) return identity;
    return `${parts[0]}:${parts[1]}`;
  };

  const resolvePreviewUrl = (value: string) => {
    try {
      const parsed = new URL(value);
      return parsed.toString();
    } catch {
      return null;
    }
  };

  const isPreviewImage = (src: string) =>
    /^data:image\//i.test(src) || /\.(png|jpe?g|gif|webp|svg)$/i.test(src);

  const isPreviewVideo = (src: string) =>
    /^data:video\//i.test(src) || /\.(mp4|webm|mov)$/i.test(src);

  const toAlphaSequence = (index: number) => {
    let value = index + 1;
    let result = '';
    while (value > 0) {
      value -= 1;
      result = String.fromCharCode(65 + (value % 26)) + result;
      value = Math.floor(value / 26);
    }
    return result;
  };

  const deriveAstroRoomId = (conversationId: string) => {
    const signs = [
      'Aquarius',
      'Pisces',
      'Aries',
      'Taurus',
      'Gemini',
      'Cancer',
      'Leo',
      'Virgo',
      'Libra',
      'Scorpio',
      'Sagittarius',
      'Capricorn',
    ];

    let hash = 5381;
    for (let i = 0; i < conversationId.length; i += 1) {
      hash = (hash * 33) ^ conversationId.charCodeAt(i);
    }
    const unsigned = hash >>> 0;

    const totalPerLetter = signs.length * 999;
    const letterIndex = Math.floor(unsigned / totalPerLetter);
    const numberIndex = Math.floor(unsigned / signs.length) % 999;
    const signIndex = unsigned % signs.length;

    const letter = toAlphaSequence(letterIndex);
    const number = String(numberIndex + 1).padStart(3, '0');
    return `${signs[signIndex]}_${number}${letter}`;
  };

  const selectedConversation = useMemo(
    () =>
      selectedConversationId
        ? conversations.find((c) => c.id === selectedConversationId) ?? null
        : null,
    [conversations, selectedConversationId]
  );
  const callRoomId = useMemo(() => {
    if (!selectedConversation) return '';
    return deriveAstroRoomId(selectedConversation.id);
  }, [selectedConversation?.id]);

  const memosEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const selectedConversationIdRef = useRef<string | null>(null);
  const selectedGroupIdRef = useRef<string | null>(null);
  const callRoomRef = useRef<Room | null>(null);
  const ringIntervalRef = useRef<number | null>(null);
  const ringAudioContextRef = useRef<AudioContext | null>(null);
  const ringPlayRef = useRef<(() => void) | null>(null);
  const ringAudioRef = useRef<HTMLAudioElement | null>(null);
  const ringOutgoingAudioRef = useRef<HTMLAudioElement | null>(null);
  const ringPrimedRef = useRef<boolean>(false);
  const outgoingRingRef = useRef<string | null>(null);
  const pendingIncomingCallRef = useRef<{
    conversationId: string;
    fromUserId: string;
    mode: 'voice' | 'video';
    createdAt: string;
  } | null>(null);

  // If AppLayout accepted a call, it stores the payload in sessionStorage so we can open the call UI here.
  useEffect(() => {
    if (!isAuthenticated) return;
    if (typeof window === 'undefined') return;
    try {
      // Prefer the native JavascriptInterface — survives client-side navigation.
      // Fall back to sessionStorage for the web-only accept path.
      let raw: string | null = null;
      const native = typeof window !== 'undefined' && (window as any).__iswiNative;
      if (native?.getPendingCall) {
        const nativeVal: string = native.getPendingCall();
        if (nativeVal) raw = nativeVal;
      }
      if (!raw) raw = sessionStorage.getItem('iswi_pending_call');
      if (!raw) return;
      const parsed = JSON.parse(raw || '{}');
      const conversationId = String(parsed?.conversationId || '').trim();
      const fromUserId = String(parsed?.fromUserId || '').trim();
      const mode = parsed?.mode === 'voice' ? 'voice' : 'video';
      const createdAt = String(parsed?.createdAt || new Date().toISOString());
      if (!conversationId || !fromUserId) return;
      if (parsed?.accepted === false) {
        // Lock screen full-screen intent — user has NOT accepted yet.
        // Only set incomingCall to show the Accept/Decline card.
        // Do NOT set pendingIncomingCallRef — the auto-open useEffect watches
        // that ref and would auto-answer the call without user input.
        setIncomingCall({ conversationId, fromUserId, mode, createdAt });
      } else {
        // Notification Answer button was tapped — call already accepted.
        // Set pendingIncomingCallRef so the auto-open useEffect connects the call.
        pendingIncomingCallRef.current = { conversationId, fromUserId, mode, createdAt };
        setSuppressIncomingCallCard(true);
      }
    } catch {
      // ignore
    }
  }, [isAuthenticated]);

  // Load conversations
  useEffect(() => {
    const loadConversations = async () => {
      if (!isAuthenticated) return;

      try {

        const response = await memoApi.getConversations(1, 100);
        setConversations(response.data);

        // Check if we need to start a new conversation
        if (userParam) {
          // Start or find conversation with this user
          const existingConvo = response.data.find(
            (c: Conversation) => c.otherUser.id === userParam
          );
          if (existingConvo) {
            setSelectedConversationId(existingConvo.id);
            setShowMobileChat(true);
          } else {
            // Start new conversation
            const newConvo = await memoApi.startConversation(userParam);
            const userResponse = await users.getById(userParam);
            const newConversation: Conversation = {
              id: newConvo.data.conversationId,
              otherUser: userResponse.data as User,
              unreadCount: 0,
              lastMemoAt: new Date().toISOString(),
            };
            setConversations([newConversation, ...response.data]);
            setSelectedConversationId(newConversation.id);
            setShowMobileChat(true);
          }
        }
      } catch (error) {
        console.error('Failed to load conversations:', error);
      } finally {

      }
    };

    loadConversations();
  }, [isAuthenticated, userParam]);

  // Auto-open a call that was accepted from outside the memos UI.
  useEffect(() => {
    if (!isAuthenticated) return;
    if (!callParam) return;
    const pending = pendingIncomingCallRef.current;
    if (!pending) return;
    if (conversations.length === 0) return;

    const conversation =
      conversations.find((c) => c.id === pending.conversationId) ||
      conversations.find((c) => c.otherUser?.id === pending.fromUserId) ||
      null;
    if (!conversation) return;

    // Consume.
    pendingIncomingCallRef.current = null;
    try {
      sessionStorage.removeItem('iswi_pending_call');
    } catch {
      // ignore
    }
    setIncomingCall(null);

    // Emit call:accept so the caller stops ringing. When accepting from the
    // Android notification the global listener never ran, so we must send it here.
    // Retry up to 5 times — socket may not be ready yet on fresh app load.
    (async () => {
      const cid = pending.conversationId;
      const uid = pending.fromUserId;
      for (let i = 0; i < 5; i++) {
        const sent = await emitSocketEvent('call:accept', { toUserId: uid, conversationId: cid });
        if (sent) break;
        await new Promise(r => setTimeout(r, 1500));
      }
    })();

    void openCall(conversation, pending.mode, { notify: false, log: false }).finally(() => {
      setSuppressIncomingCallCard(false);
    });
  }, [isAuthenticated, callParam, conversations]);

  // Restore last conversation when list is available
  useEffect(() => {
    if (!isAuthenticated) return;
    if (userParam) return;
    if (conversations.length === 0) return;
    const existing = selectedConversationId
      ? conversations.find((c) => c.id === selectedConversationId)
      : null;
    const fallback = existing ?? conversations[0];
    if (!fallback) return;
    if (selectedConversationId !== fallback.id) {
      setSelectedConversationId(fallback.id);
      setShowMobileChat(true);
    }
  }, [isAuthenticated, userParam, conversations, selectedConversationId]);

  // Load associates
  useEffect(() => {
    const loadAssociates = async () => {
      if (!isAuthenticated || !currentUser?.id) return;
      try {
        setIsAssociatesLoading(true);
        const response = await users.getAssociates(currentUser.id);
        setAssociates(response.data);
      } catch (error) {
        console.error('Failed to load associates:', error);
        setAssociates([]);
      } finally {
        setIsAssociatesLoading(false);
      }
    };

    loadAssociates();
  }, [isAuthenticated, currentUser?.id]);

  // Load external contacts
  useEffect(() => {
    const loadContacts = async () => {
      if (!isAuthenticated) return;
      try {
        setIsContactsLoading(true);
        const response = await memoApi.getContacts(1, 200);
        setExternalContacts(response.data);
      } catch (error) {
        console.error('Failed to load contacts:', error);
        setExternalContacts([]);
      } finally {
        setIsContactsLoading(false);
      }
    };

    loadContacts();
  }, [isAuthenticated]);

  // Load groups
  useEffect(() => {
    const loadGroups = async () => {
      if (!isAuthenticated) return;
      try {
        setIsGroupsLoading(true);
        const response = await memoApi.getGroups(1, 100);
        setGroups(response.data);
      } catch (error) {
        console.error('Failed to load groups:', error);
        setGroups([]);
      } finally {
        setIsGroupsLoading(false);
      }
    };

    loadGroups();
  }, [isAuthenticated]);

  useEffect(() => {
    if (!incomingCall) {
      setIncomingCaller(null);
      stopRingPulse();
      return;
    }

    const fromUserId = incomingCall.fromUserId;
    const fromConversation = conversations.find((c) => c.otherUser.id === fromUserId);
    const fromAssociate = associates.find((a) => a.id === fromUserId);
    const fallback = fromConversation?.otherUser || fromAssociate;
    if (fallback) {
      setIncomingCaller(fallback);
    }

    let cancelled = false;
    if (!fallback) {
      users
        .getById(fromUserId)
        .then((res) => {
          if (cancelled) return;
          setIncomingCaller(res.data as User);
        })
        .catch(() => {
          if (cancelled) return;
          setIncomingCaller(null);
        });
    }

    startRingPulse('incoming');
    ringPlayRef.current = () => {
      void startRingPulse('incoming');
    };

    return () => {
      cancelled = true;
      ringPlayRef.current = null;
      stopRingPulse();
    };
  }, [incomingCall, conversations, associates, callSoundEnabled]);

  useEffect(() => {
    incomingCallRef.current = incomingCall;
  }, [incomingCall]);

  useEffect(() => {
    const unlock = () => {
      if (!ringAudioContextRef.current) return;
      if (ringAudioContextRef.current.state === 'suspended') {
        ringAudioContextRef.current.resume().then(() => setIsAudioUnlocked(true)).catch(() => undefined);
      }
    };
    window.addEventListener('pointerdown', unlock);
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  useEffect(() => {
    const primeOnGesture = () => {
      if (!callSoundEnabled || ringPrimedRef.current) return;
      primeCallSound().then((ok) => {
        if (ok) ringPrimedRef.current = true;
      });
    };
    window.addEventListener('pointerdown', primeOnGesture);
    return () => window.removeEventListener('pointerdown', primeOnGesture);
  }, [callSoundEnabled]);

  useEffect(() => {
    const onNativeCallTakeover = () => {
      if (callRoomRef.current) closeCall({ notifyPeer: false });
    };
    window.addEventListener('iswi:incoming-call-native', onNativeCallTakeover);
    return () => window.removeEventListener('iswi:incoming-call-native', onNativeCallTakeover);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Socket connection
  useEffect(() => {
    if (!isAuthenticated) return;
    const token = getToken();
    if (!token) return;

    const socketUrl = API_URL.replace(/\/api\/v1\/?$/, '');
    const socketPath = '/socket.io';
    let transportFallbackApplied = false;
    const resolveSocketToken = () => getToken() || token;

    const connectSocket = () => {
      const next = io(socketUrl, {
        path: socketPath,
        auth: { token: resolveSocketToken() },
        transports: ['polling', 'websocket'],
        reconnection: true,
        timeout: 15000,
        reconnectionDelay: 1000,
      });
      socketRef.current = next;
      return next;
    };

    const socket = connectSocket();

    const rejoinActiveRooms = (target: Socket) => {
      const activeConversationId = selectedConversationIdRef.current;
      if (activeConversationId) {
        target.emit('join:conversation', activeConversationId);
      }
      const activeGroupId = selectedGroupIdRef.current;
      if (activeGroupId) {
        target.emit('join:group', activeGroupId);
      }
    };

    const registerHandlers = (target: Socket) => {
      target.io.on('reconnect_attempt', () => {
        target.auth = { token: resolveSocketToken() };
      });

      target.on('connect', () => {
        rejoinActiveRooms(target);
      });

      target.on('connect_error', (error) => {
        target.auth = { token: resolveSocketToken() };
        const msg = String(error?.message || '').toLowerCase();
        const isTimeout = msg.includes('timeout');

        // First fallback: keep the current path, switch transport order, and increase timeout.
        if (!transportFallbackApplied && isTimeout) {
          transportFallbackApplied = true;
          target.io.opts.transports = ['polling', 'websocket'];
          target.io.opts.timeout = 30000;
          try {
            target.disconnect();
          } catch {
            // ignore
          }
          target.connect();
          return;
        }

        console.error('Memos socket connect_error:', error?.message || error);
      });

      target.on('memo:new', (memo: Memo) => {
      const conversationId = memo.conversationId ?? null;
      const groupId = memo.groupId ?? null;

      if (groupId) {
        if (memo.sender.id !== currentUser?.id) {
          if (selectedGroupIdRef.current === groupId) {
            setGroupMemos((prev) => {
              if (prev.some((existing) => existing.id === memo.id)) return prev;
              return [...prev, memo];
            });
          }
        }

        setGroups((prev) => {
          const existing = prev.find((g) => g.id === groupId);
          if (!existing) return prev;
          const isActive = selectedGroupIdRef.current === groupId;
          const bumped = {
            ...existing,
            lastMemo: memo,
            lastMemoAt: memo.createdAt,
            unreadCount:
              memo.sender.id === currentUser?.id || isActive
                ? existing.unreadCount
                : existing.unreadCount + 1,
          };
          return [bumped, ...prev.filter((g) => g.id !== groupId)];
        });
        return;
      }

      if (memo.sender.id === currentUser?.id) return;
      if (conversationId && selectedConversationIdRef.current === conversationId) {
        setMemos((prev) => {
          if (prev.some((existing) => existing.id === memo.id)) return prev;
          return [...prev, memo];
        });
        memoApi.markRead(memo.id).catch(() => undefined);
      }

      if (!conversationId) return;
      setConversations((prev) => {
        const existing = prev.find((c) => c.id === conversationId);
        if (!existing) return prev;
        const isActive = selectedConversationIdRef.current === conversationId;
        const bumped = {
          ...existing,
          lastMemo: memo,
          lastMemoAt: memo.createdAt,
          unreadCount:
            memo.sender.id === currentUser?.id || isActive
              ? existing.unreadCount
              : existing.unreadCount + 1,
        };
        return [bumped, ...prev.filter((c) => c.id !== conversationId)];
      });

      // Native notification when app is backgrounded or window is hidden
      if (document.visibilityState !== 'visible' || (window as any).iswiDesktop) {
        const senderName = memo.sender?.displayName || memo.sender?.username || 'Someone';
        const msgPreview = memo.content
          ? memo.content.replace(/<[^>]+>/g, '').slice(0, 80)
          : 'Sent you a message';
        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            const n = new Notification(senderName, { body: msgPreview, tag: `memo-${memo.id}` });
            n.onclick = () => {
              if ((window as any).iswiDesktop) {
                (window as any).iswiDesktop.focusWindow();
              } else {
                window.focus();
              }
              n.close();
            };
          } catch { /* ignore */ }
        }
      }
      });

      target.on('memo:read', (data: { memoId: string; readBy: string }) => {
      if (data.readBy === currentUser?.id) return;
      setMemos((prev) =>
        prev.map((memo) =>
          memo.id === data.memoId ? { ...memo, isRead: true } : memo
        )
      );
      });

      target.on('typing:start', (data: { conversationId?: string; userId: string }) => {
      if (
        data.conversationId &&
        data.conversationId === selectedConversationIdRef.current &&
        data.userId !== currentUser?.id
      ) {
        setIsOtherTyping(true);
      }
      });

      target.on('typing:stop', (data: { conversationId?: string; userId: string }) => {
      if (
        data.conversationId &&
        data.conversationId === selectedConversationIdRef.current &&
        data.userId !== currentUser?.id
      ) {
        setIsOtherTyping(false);
      }
      });

      target.on(
      'call:invite',
      (data: { conversationId: string; fromUserId: string; mode: 'voice' | 'video'; createdAt: string }) => {
        if (!data?.conversationId || !data?.fromUserId) return;
        if (data.fromUserId === currentUser?.id) return;
        const pending = pendingIncomingCallRef.current;
        if (
          suppressIncomingCallCard &&
          pending &&
          pending.conversationId === data.conversationId &&
          pending.fromUserId === data.fromUserId
        ) {
          return;
        }
        setIncomingCall({
          conversationId: data.conversationId,
          fromUserId: data.fromUserId,
          mode: data.mode,
          createdAt: data.createdAt,
        });
        // Electron desktop: surface window urgently for incoming calls
        if (typeof window !== 'undefined' && (window as any).iswiDesktop) {
          (window as any).iswiDesktop.incomingCall({
            callerId: data.fromUserId,
            mode:     data.mode,
          });
        }
        if (callSoundEnabled) {
          void testCallSound(true);
        }
      }
      );

      target.on('call:accept', (data: { conversationId: string; fromUserId: string }) => {
      if (!data?.conversationId) return;
      if (data.fromUserId === currentUser?.id) return;
      // Always stop ring on accept — if you receive call:accept you are the
      // caller and should always stop ringing regardless of ID match
      stopRingPulse();
      outgoingRingRef.current = null;
      showToast('Call accepted');
      });

      target.on('call:reject', (data: { conversationId: string; fromUserId: string }) => {
      if (!data?.conversationId) return;
      if (data.fromUserId === currentUser?.id) return;
      // closeCall may be a stale closure — call stable state setters directly
      // as well to guarantee the UI closes regardless.
      closeCall({ notifyPeer: false });
      setIsCallOpen(false);
      setIsCallFullscreen(false);
      setActiveCallConversationId(null);
      setCallSession(null);
      setCallBannerMessage('Associate Unavailable, Please Try Again Later');
      window.setTimeout(() => setCallBannerMessage(null), 6000);
      });

      target.on('call:end', (data: { conversationId: string; fromUserId: string }) => {
      if (!data?.conversationId) return;
      if (data.fromUserId === currentUser?.id) return;
      const pendingIncoming = incomingCallRef.current;
      if (
        pendingIncoming &&
        pendingIncoming.conversationId === data.conversationId &&
        pendingIncoming.fromUserId === data.fromUserId
      ) {
        stopRingPulse();
        setIncomingCall(null);
        setIncomingCaller(null);
        setCallBannerMessage('Caller ended the call before you answered.');
        window.setTimeout(() => setCallBannerMessage(null), 6000);
        return;
      }
      if (data.conversationId !== activeCallConversationIdRef.current) return;
      if (outgoingRingRef.current === data.conversationId) {
        stopRingPulse();
        outgoingRingRef.current = null;
      }
      setCallBannerMessage('Call ended by the other user.');
      window.setTimeout(() => setCallBannerMessage(null), 6000);
      closeCall({ notifyPeer: false });
      });
    };

    registerHandlers(socket);

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isAuthenticated, currentUser?.id, suppressIncomingCallCard]);

  // Join/leave conversation rooms
  useEffect(() => {
    selectedConversationIdRef.current = selectedConversation?.id ?? null;
    const socket = socketRef.current;
    if (!socket || !selectedConversation?.id) return;

    socket.emit('join:conversation', selectedConversation.id);
    return () => {
      socket.emit('leave:conversation', selectedConversation.id);
    };
  }, [selectedConversation?.id]);

  // Join/leave group rooms
  useEffect(() => {
    selectedGroupIdRef.current = selectedGroupId ?? null;
    const socket = socketRef.current;
    if (!socket || !selectedGroupId) return;
    socket.emit('join:group', selectedGroupId);
    return () => {
      socket.emit('leave:group', selectedGroupId);
    };
  }, [selectedGroupId]);

  const ensureSocketConnected = useCallback(async (): Promise<Socket | null> => {
    const socket = socketRef.current;
    if (!socket) return null;
    if (socket.connected) return socket;

    const latestToken = getToken();
    if (latestToken) {
      socket.auth = { token: latestToken };
    }

    if (!socket.active) {
      socket.connect();
    }

    await new Promise<void>((resolve, reject) => {
      const onConnect = () => {
        cleanup();
        resolve();
      };
      const onError = (error: unknown) => {
        cleanup();
        reject(error);
      };
      const timeout = window.setTimeout(() => {
        cleanup();
        reject(new Error('socket connect timeout'));
      }, 6000);

      const cleanup = () => {
        socket.off('connect', onConnect);
        socket.off('connect_error', onError);
        window.clearTimeout(timeout);
      };

      socket.on('connect', onConnect);
      socket.on('connect_error', onError);
    }).catch(() => undefined);

    return socket.connected ? socket : null;
  }, []);

  const emitSocketEvent = useCallback(
    async (event: string, payload: Record<string, unknown>) => {
      const socket = await ensureSocketConnected();
      if (!socket) {
        console.warn(`Socket emit failed (${event}): not connected`);
        return false;
      }
      socket.emit(event, payload);
      return true;
    },
    [ensureSocketConnected]
  );

  // Load memos when conversation is selected
  useEffect(() => {
    const loadMemos = async () => {
      if (!selectedConversation) return;

      try {
        setIsMemosLoading(true);
        setMemosError('');
        const response = await memoApi.getMemos(selectedConversation.id);
        const ordered = response.data.reverse();
        setMemos(ordered); // Reverse to show oldest first
        const unread = ordered.filter(
          (memo) => memo.sender.id !== currentUser?.id && !memo.isRead
        );
        if (unread.length) {
          await Promise.all(unread.map((memo) => memoApi.markRead(memo.id)));
        }
      } catch (error) {
        console.error('Failed to load memos:', error);
        const msg = error instanceof ApiError ? error.message : 'Failed to load memos';
        setMemosError(msg);
        setMemos([]);
      } finally {
        setIsMemosLoading(false);
      }
    };

    loadMemos();
  }, [selectedConversation]);

  // Load group memos when group is selected
  useEffect(() => {
    const loadGroupMemos = async () => {
      if (!selectedGroupId) return;
      try {
        setIsGroupMemosLoading(true);
        setGroupMemosError('');
        const response = await memoApi.getGroupMemos(selectedGroupId, 1, 200);
        const ordered = response.data.reverse();
        setGroupMemos(ordered);
      } catch (error) {
        console.error('Failed to load group memos:', error);
        const msg = error instanceof ApiError ? error.message : 'Failed to load group memos';
        setGroupMemosError(msg);
        setGroupMemos([]);
      } finally {
        setIsGroupMemosLoading(false);
      }
    };

    loadGroupMemos();
  }, [selectedGroupId]);

  // Scroll to bottom when memos change
  useEffect(() => {
    memosEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [memos]);

  // Reset memo search when switching conversations
  useEffect(() => {
    setMemoSearchQuery('');
    setIsOtherTyping(false);
  }, [selectedConversation?.id]);

  useEffect(() => {
    activeCallConversationIdRef.current = activeCallConversationId;
  }, [activeCallConversationId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    setNotificationPermission(Notification.permission);
  }, []);

  useEffect(() => {
    setMemoSearchQuery('');
  }, [selectedGroupId]);

  useEffect(() => {
    if (activePanel === 'calls' || activePanel === 'status') {
      setShowMobileChat(true);
    }
    if (activePanel === 'groups' && selectedGroupId) {
      setShowMobileChat(true);
    }
  }, [activePanel, selectedGroupId]);

  useEffect(() => {
    if (isCallOpen) return;
    setCallSession(null);
    setIsCallOpen(false);
    setIsCallFullscreen(false);
    setCallConnectEnabled(true);
    setCallRuntimeError(null);
  }, [selectedConversation?.id, isCallOpen]);

  useEffect(() => {
    const loadReposts = async () => {
      const urls = memos
        .map((memo) => parseRepostUrl(memo.content))
        .filter(Boolean) as string[];
      if (urls.length === 0) return;

      const next: Record<string, VideoItem> = { ...repostVideos };
      const toFetch: string[] = [];

      urls.forEach((url) => {
        try {
          const u = new URL(url);
          const parts = u.pathname.split('/').filter(Boolean);
          if (parts[0] === 'the-floor' && parts[1] === 'watch' && parts[2]) {
            const id = parts[2];
            if (!next[id]) toFetch.push(id);
          }
        } catch {
          // ignore
        }
      });

      if (toFetch.length === 0) return;
      const results = await Promise.all(
        toFetch.map((id) =>
          videos
            .getById(id)
            .then((res) => ({ id, video: res.data }))
            .catch(() => null)
        )
      );
      const updated: Record<string, VideoItem> = { ...next };
      results.forEach((item) => {
        if (item?.id && item.video) updated[item.id] = item.video;
      });
      setRepostVideos(updated);
    };

    loadReposts();
  }, [memos]);

  useEffect(() => {
    if (!selectedConversation?.id) return;
    if (typeof window !== 'undefined') {
      localStorage.setItem('lastMemoConversationId', selectedConversation.id);
    }
  }, [selectedConversation?.id]);
  useEffect(() => {
    if (!sharePreview || !sharePreview.startsWith('blob:')) return;
    return () => {
      URL.revokeObjectURL(sharePreview);
    };
  }, [sharePreview]);
  useEffect(() => {
    if (!isCallOpen) {
      setIsMicMuted(false);
      setIsCameraOff(false);
      setIsScreenSharing(false);
    }
  }, [isCallOpen]);

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isDragActive) setIsDragActive(true);
  };

  const handleDragLeave = () => {
    setIsDragActive(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragActive(false);
    const files = event.dataTransfer.files;
    if (!files || files.length === 0) return;
    addAttachment(files, 'file');
    const file = files[0];
    if (!file) return;
    setShareFileName(file.name);
    setShareUrl('');
    setSharePreview(URL.createObjectURL(file));
  };

  const handleShareUrlChange = (value: string) => {
    setShareUrl(value);
    setShareFileName(null);
    const preview = resolvePreviewUrl(value.trim());
    setSharePreview(preview);
  };

  const handleShareUrlSubmit = () => {
    const trimmed = shareUrl.trim();
    if (!trimmed) return;
    setNewMemo(trimmed);
    inputRef.current?.focus();
  };

  const ensureConversation = async (associate: User): Promise<Conversation | null> => {
    const existing = conversations.find((c) => c.otherUser.id === associate.id);
    if (existing) return existing;

    try {
      const response = await memoApi.startConversation(associate.id);
      const newConversation: Conversation = {
        id: response.data.conversationId,
        otherUser: associate,
        unreadCount: 0,
        lastMemoAt: new Date().toISOString(),
      };
      setConversations((prev) => [newConversation, ...prev]);
      return newConversation;
    } catch (error) {
      console.error('Failed to start conversation:', error);
      showToast('Unable to start a new memo thread yet.');
      return null;
    }
  };

  const handleSelectAssociate = async (associate: User) => {
    const conversation = await ensureConversation(associate);
    if (!conversation) return;
    setSelectedConversationId(conversation.id);
    setShowMobileChat(true);
    setActivePanel('messages');
  };

  const addAttachment = (files: FileList | null, kind: Attachment['kind']) => {
    if (!files || files.length === 0) return;
    const maxFiles = 6;
    const available = Math.max(0, maxFiles - attachments.length);
    if (available === 0) {
      showToast('You can attach up to 6 files.');
      return;
    }

    const next = Array.from(files)
      .slice(0, available)
      .map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        kind,
      }));
    if (next.length === 0) return;
    setAttachments((prev) => [...prev, ...next]);
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const deriveMemoType = (items: Attachment[], text: string): MemoType => {
    if (text.trim()) return 'TEXT';
    if (items.length === 0) return 'TEXT';
    const kinds = new Set(
      items.map((item) => {
        const type = item.file.type;
        if (type.startsWith('image/')) return 'image';
        if (type.startsWith('video/')) return 'video';
        if (type.startsWith('audio/')) return 'audio';
        return 'file';
      })
    );
    if (kinds.size === 1) {
      const [kind] = Array.from(kinds);
      if (kind === 'image') return 'IMAGE';
      if (kind === 'video') return 'VIDEO';
      if (kind === 'audio') return 'AUDIO';
    }
    return 'FILE';
  };

  const parseRepostUrl = (content?: string | null) => {
    if (!content) return null;
    const match = content.match(/::repost::(https?:\/\/[^\s]+)\s*/i);
    return match ? match[1] : null;
  };

  const stripRepostMarker = (content?: string | null) => {
    if (!content) return '';
    return content.replace(/::repost::(https?:\/\/[^\s]+)\s*/i, '').trim();
  };

  const handleDocumentSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    addAttachment(files, 'file');
    const file = files[0];
    if (file) {
      setShareFileName(file.name);
      setShareUrl('');
      setSharePreview(URL.createObjectURL(file));
    }
    event.target.value = '';
  };

  const logCallMemo = async (conversationId: string, content: string) => {
    try {
      await memoApi.sendMemo(conversationId, {
        content,
        memoType: 'CALL',
      });
    } catch (error) {
      // Ignore call log failures
    }
  };

  const openCall = async (
    conversation: Conversation,
    mode: 'voice' | 'video',
    options: { notify?: boolean; log?: boolean } = {}
  ) => {
    const { notify = true, log = true } = options;
    if (!isAuthenticated || !getToken()) {
      setCallAuthError('Your session expired. Please sign in again.');
      return;
    }
    if (isCallOpen) {
      setCallAuthError('A call is already in progress.');
      return;
    }
    const isValidId = (value: string) => /^[a-zA-Z0-9_-]{10,}$/.test(value);

    const otherUserId = String(conversation?.otherUser?.id || '').trim();
    if (!isValidId(otherUserId)) {
      setCallAuthError('Invalid conversation for call setup.');
      return;
    }
    const candidateConversationId = String(conversation?.id || '').trim();
    let conversationId = candidateConversationId;
    if (!isValidId(conversationId)) {
      try {
        const ensured = await memoApi.startConversation(otherUserId);
        const ensuredId = String(ensured?.data?.conversationId || '').trim();
        if (isValidId(ensuredId)) {
          conversationId = ensuredId;
        }
      } catch {
        // If ensure fails, continue with the current id when it's valid.
      }
    }
    if (!isValidId(conversationId)) {
      setCallAuthError('Unable to prepare conversation for call setup.');
      return;
    }
    if (conversationId !== candidateConversationId) {
      setConversations((prev) =>
        prev.map((c) => (c.id === candidateConversationId ? { ...c, id: conversationId } : c))
      );
    }

    if (isCallAuthLoading && activeCallConversationId === conversationId) {
      return;
    }

    try {
      const preflight = await memoApi.getCallPreflight();
      const status = preflight?.data;
      if (!status?.ready) {
        const details = Array.isArray(status?.issues) ? status.issues.join(' ') : '';
        const message =
          (status?.message && String(status.message).trim()) ||
          details ||
          'Call setup is not configured.';
        setCallAuthError(message);
        return;
      }
    } catch (error) {
      if (error instanceof ApiError) {
        const message =
          (error.body && (error.body.message || error.body.error)) ||
          error.message ||
          'Unable to verify call setup.';
        setCallAuthError(String(message));
      } else {
        setCallAuthError('Unable to verify call setup.');
      }
      return;
    }

    if (selectedConversationId !== conversationId) {
      setCallSession(null);
      setCallAuthError(null);
      setCallRuntimeError(null);
    }

    setSelectedConversationId(conversationId);
    setShowMobileChat(true);

    if (!callRoomRef.current) {
      const room = new Room();
      callRoomRef.current = room;
      setCallRoomInstance(room);
    }

    setCallMode(mode);
    setIsCallOpen(true);
    setIsCallFullscreen(false);
    setIsMicMuted(false);
    setIsCameraOff(mode === 'voice');
    setIsScreenSharing(false);
    setActiveCallConversationId(conversationId);
    setCallAuthError(null);
    setCallRuntimeError(null);
    const shouldShowMediaPrompt = !hasSeenCallMediaPrompt();
    setCallConnectEnabled(!shouldShowMediaPrompt);
    setMediaPermissionError(null);
    setShowMediaPermissionPrompt(shouldShowMediaPrompt);

    if (notify) {
      const sentViaSocket = await emitSocketEvent('call:invite', {
        toUserId: conversation.otherUser.id,
        conversationId,
        mode,
      });
      if (!sentViaSocket) {
        try {
          await memoApi.sendCallInvite({
            conversationId,
            toUserId: conversation.otherUser.id,
            mode,
          });
        } catch (error) {
          console.error('call-invite fallback failed', error);
          setCallAuthError('Could not deliver call invite right now. Please try again.');
          return;
        }
      }
    }
    if (notify) {
      outgoingRingRef.current = conversationId;
      await startRingPulse('outgoing');
    }

    if (log) {
      logCallMemo(conversationId, 'Started a call');
    }

    if (!callSession) {
      setIsCallAuthLoading(true);
      try {
        const tokenResponse = await memoApi.getCallToken(conversationId);

        // Recover once if conversation id is stale on backend.
        if (!tokenResponse?.data?.token || !tokenResponse?.data?.url || !tokenResponse?.data?.roomId) {
          throw new ApiError(400, 'Invalid call token response.');
        }

        const normalized = normalizeCallSession(tokenResponse.data);
        if (!normalized) {
          throw new ApiError(400, 'Invalid call token response.');
        }
        setCallSession(normalized);
      } catch (error) {
        if (error instanceof ApiError && [400, 404].includes(error.status)) {
          try {
            const ensured = await memoApi.startConversation(otherUserId);
            const ensuredId = String(ensured?.data?.conversationId || '').trim();
            if (isValidId(ensuredId) && ensuredId !== conversationId) {
              conversationId = ensuredId;
              setConversations((prev) =>
                prev.map((c) => (c.id === candidateConversationId ? { ...c, id: ensuredId } : c))
              );
              setSelectedConversationId(ensuredId);
              setActiveCallConversationId(ensuredId);
              const retry = await memoApi.getCallToken(ensuredId);
              const normalized = normalizeCallSession(retry.data);
              if (!normalized) throw new ApiError(400, 'Invalid call token response.');
              setCallSession(normalized);
              setCallAuthError(null);
              return;
            }
          } catch (retryError) {
            if (retryError instanceof ApiError) {
              console.error('call-token retry failed', {
                status: retryError.status,
                message: retryError.message,
                body: retryError.body,
              });
              const message =
                (retryError.body && (retryError.body.message || retryError.body.error)) ||
                retryError.message ||
                'Unable to start call authentication.';
              setCallAuthError(String(message));
            } else {
              setCallAuthError('Unable to start call authentication.');
            }
            return;
          }
        }

        if (error instanceof ApiError) {
          const extractedStatus =
            typeof error.status === 'number'
              ? error.status
              : typeof (error as any)?.statusCode === 'number'
                ? (error as any).statusCode
                : undefined;
          const extractedMessage =
            String(
              error.message ||
              (error as any)?.error ||
              (error.body && (error.body.message || error.body.error)) ||
              ''
            ).trim();
          const ownProps = Object.fromEntries(
            Object.getOwnPropertyNames(error).map((k) => [k, (error as any)[k]])
          );
          console.error('call-token failed', {
            status: extractedStatus,
            message: extractedMessage,
            body: error.body,
            errorProps: ownProps,
          });
          const message =
            (error.body && (error.body.message || error.body.error)) ||
            extractedMessage ||
            'Unable to start call authentication.';
          setCallAuthError(String(message));
        } else {
          const genericMessage =
            error instanceof Error ? error.message : String(error || 'Unknown error');
          console.error('call-token failed (non-api)', { message: genericMessage, raw: error });
          setCallAuthError('Unable to start call authentication.');
        }
      } finally {
        setIsCallAuthLoading(false);
      }
    }
  };

  const handleAcceptIncomingCall = async () => {
    if (!incomingCall) return;
    stopRingPulse();
    const conversation =
      conversations.find((c) => c.id === incomingCall.conversationId) || null;
    if (!conversation) {
      setIncomingCall(null);
      return;
    }
    await emitSocketEvent('call:accept', {
      toUserId: incomingCall.fromUserId,
      conversationId: incomingCall.conversationId,
    });
    setIncomingCall(null);
    await openCall(conversation, incomingCall.mode, { notify: false, log: false });
  };

  const handleRejectIncomingCall = async () => {
    if (!incomingCall) return;
    stopRingPulse();
    await emitSocketEvent('call:reject', {
      toUserId: incomingCall.fromUserId,
      conversationId: incomingCall.conversationId,
    });
    logCallMemo(incomingCall.conversationId, 'Call rejected');
    setIncomingCall(null);
    window.dispatchEvent(new CustomEvent('iswi:call:ended', { detail: incomingCall }));
  };

  const handleOpenCallPicker = (mode: 'voice' | 'video') => {
    setPendingCallMode(mode);
    setIsCallPickerOpen(true);
  };

  const handleStartCallForAssociate = async (associate: User) => {
    const conversation = await ensureConversation(associate);
    if (!conversation) return;
    setIsCallPickerOpen(false);
    await openCall(conversation, pendingCallMode, { notify: true, log: true });
  };

  const handleStartNetworkCall = async () => {
    const trimmed = networkMatrixId.trim();
    if (!trimmed) return;
    try {
      setIsNetworkCallLoading(true);
      const result = await users.getByMatrixUserId(trimmed);
      const associate = result.data as User;
      const conversation = await ensureConversation(associate);
      if (!conversation) return;
      setIsNetworkCallOpen(false);
      setNetworkMatrixId('');
      await openCall(conversation, pendingCallMode, { notify: true, log: true });
    } catch (error: any) {
      showToast(error?.message || 'Matrix ID not found.');
    } finally {
      setIsNetworkCallLoading(false);
    }
  };

  const toggleMic = async () => {
    const room = callRoomRef.current;
    if (!room) return;
    const nextMuted = !isMicMuted;
    try {
      await room.localParticipant.setMicrophoneEnabled(!nextMuted);
      setIsMicMuted(nextMuted);
    } catch (error) {
      const name = (error as Error | undefined)?.name || '';
      if (name === 'NotAllowedError') {
        setMediaPermissionError('Microphone permission was denied.');
        setShowMediaPermissionPrompt(true);
        setCallConnectEnabled(false);
        return;
      }
      throw error;
    }
  };

  const enableCamera = async (enabled: boolean) => {
    const room = callRoomRef.current;
    if (!room) return;

    try {
      const publication = await room.localParticipant.setCameraEnabled(enabled);
      if (enabled && !publication) {
        setIsCameraOff(true);
        return;
      }
      setIsCameraOff(!enabled);
      return;
    } catch (error) {
      const name = (error as Error | undefined)?.name || '';
      if (enabled && name === 'NotFoundError') {
        try {
          const devices = await Room.getLocalDevices('videoinput', true);
          if (devices.length > 0) {
            const fallbackPub = await room.localParticipant.setCameraEnabled(true, {
              deviceId: devices[0].deviceId,
            });
            if (!fallbackPub) {
              setIsCameraOff(true);
              return;
            }
            setIsCameraOff(false);
            return;
          }
        } catch {
          // fall through to disable
        }
      }
      if (enabled && name === 'NotAllowedError') {
        setMediaPermissionError('Camera permission was denied.');
        setShowMediaPermissionPrompt(true);
        setCallConnectEnabled(false);
        setIsCameraOff(true);
        return;
      }
      setIsCameraOff(true);
    }
  };

  const requestMediaPermissions = async (mode: 'voice' | 'video') => {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setMediaPermissionError('Camera/microphone permissions require HTTPS (or localhost).');
      return false;
    }
    if (!navigator?.mediaDevices?.getUserMedia) {
      setMediaPermissionError('This browser does not support camera/microphone permissions.');
      return false;
    }

    setIsRequestingMediaPermission(true);
    setMediaPermissionError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mode === 'video',
      });
      stream.getTracks().forEach((t) => t.stop());
      return true;
    } catch (error) {
      const name = (error as Error | undefined)?.name || '';
      if (name === 'NotAllowedError') {
        setMediaPermissionError(
          'Permission denied. Enable mic/camera in your browser settings and try again.'
        );
        return false;
      }
      if (name === 'NotFoundError') {
        setMediaPermissionError('No microphone/camera found on this device.');
        return false;
      }
      setMediaPermissionError('Unable to request camera/microphone permissions.');
      return false;
    } finally {
      setIsRequestingMediaPermission(false);
    }
  };

  const toggleCamera = async () => {
    const room = callRoomRef.current;
    if (!room) return;
    const nextOff = !isCameraOff;
    try {
      await enableCamera(!nextOff);
    } catch {
      setIsCameraOff(true);
    }
  };

  const toggleScreenShare = async () => {
    const room = callRoomRef.current;
    if (!room) return;
    const nextSharing = !isScreenSharing;
    await room.localParticipant.setScreenShareEnabled(nextSharing);
    setIsScreenSharing(nextSharing);
  };

  const switchCallMode = async (mode: 'voice' | 'video') => {
    if (callMode === mode) return;
    setCallMode(mode);
    if (mode === 'video') {
      setIsCameraOff(false);
      await enableCamera(true);
      return;
    }
    setIsCameraOff(true);
    await enableCamera(false);
  };

  const closeCall = (options: { notifyPeer?: boolean } = {}) => {
    const { notifyPeer = true } = options;
    stopRingPulse();
    outgoingRingRef.current = null;
    if (notifyPeer && activeCallConversationId) {
      const conversation = conversations.find((c) => c.id === activeCallConversationId);
      if (conversation) {
        void emitSocketEvent('call:end', {
          toUserId: conversation.otherUser.id,
          conversationId: conversation.id,
        });
      }
    }
    callRoomRef.current?.disconnect();
    callRoomRef.current = null;
    setCallRoomInstance(null);
    (window as any).__iswiNative?.endCall?.();
    setIsCallOpen(false);
    setIsCallFullscreen(false);
    setCallSession(null);
    setActiveCallConversationId(null);
    window.dispatchEvent(new CustomEvent('iswi:call:ended', { detail: { conversationId: activeCallConversationId } }));
  };

  const resetContactForm = () => {
    setContactForm({ name: '', email: '', phone: '', label: '' });
    setContactError('');
  };

  const handleCreateContact = async () => {
    const name = contactForm.name.trim();
    const email = contactForm.email.trim();
    const phone = contactForm.phone.trim();
    if (!name) {
      setContactError('Name is required.');
      return;
    }
    if (!email && !phone) {
      setContactError('Email or phone is required.');
      return;
    }

    try {
      setIsContactSaving(true);
      const response = await memoApi.createContact({
        name,
        email: email || undefined,
        phone: phone || undefined,
        label: contactForm.label.trim() || undefined,
      });
      setExternalContacts((prev) => {
        const filtered = prev.filter((c) => c.id !== response.data.id);
        return [response.data, ...filtered];
      });
      setIsContactDialogOpen(false);
      resetContactForm();
      showToast('Contact saved.');
    } catch (error) {
      console.error('Failed to create contact:', error);
      setContactError('Could not save contact yet.');
    } finally {
      setIsContactSaving(false);
    }
  };

  const emitTyping = () => {
    const socket = socketRef.current;
    if (!socket || !selectedConversation?.id) return;
    socket.emit('typing:start', { conversationId: selectedConversation.id });
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      socket.emit('typing:stop', { conversationId: selectedConversation.id });
    }, 1200);
  };

  const handleSendMemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSending) return;
    const isGroupMode = activePanel === 'groups' && selectedGroupId;
    if (!selectedConversation && !isGroupMode) return;

    const memoContent = newMemo.trim();
    if (!memoContent && attachments.length === 0) return;

    const pendingAttachments = attachments;
    setNewMemo('');
    setAttachments([]);
    setIsSending(true);

    try {
      let mediaUrls: string[] = [];
      let mediaTypes: string[] = [];
      let memoType: MemoType = 'TEXT';

      if (attachments.length > 0) {
        const uploadResponse = await memoApi.uploadMedia(attachments.map((a) => a.file));
        mediaUrls = uploadResponse.data.mediaUrls;
        mediaTypes = uploadResponse.data.mediaTypes;
        memoType = deriveMemoType(attachments, memoContent);
      }

      // Optimistic update
      const tempMemo: Memo = {
        id: `temp-${Date.now()}`,
        sender: currentUser!,
        content: memoContent || (mediaUrls.length ? 'Sent an attachment' : ''),
        mediaUrls,
        mediaTypes,
        memoType,
        isRead: false,
        isDeleted: false,
        createdAt: new Date().toISOString(),
      };

      if (isGroupMode) {
        setGroupMemos((prev) => [...prev, tempMemo]);
        const response = await memoApi.sendGroupMemo(selectedGroupId, {
          content: memoContent || undefined,
          mediaUrls,
          mediaTypes,
          memoType,
        });
        setGroupMemos((prev) =>
          prev.map((m) => (m.id === tempMemo.id ? response.data : m))
        );
      } else if (selectedConversation) {
        setMemos((prev) => [...prev, tempMemo]);
        const response = await memoApi.sendMemo(selectedConversation.id, {
          content: memoContent || undefined,
          mediaUrls,
          mediaTypes,
          memoType,
        });
        setMemos((prev) =>
          prev.map((m) => (m.id === tempMemo.id ? response.data : m))
        );
      }
    } catch (error) {
      console.error('Failed to send memo:', error);
      // Remove temp memo on error
      if (activePanel === 'groups') {
        setGroupMemos((prev) => prev.filter((m) => !m.id.startsWith('temp-')));
      } else {
        setMemos((prev) => prev.filter((m) => !m.id.startsWith('temp-')));
      }
      setNewMemo(memoContent); // Restore memo
      setAttachments(pendingAttachments);
    } finally {
      setIsSending(false);
      const socket = socketRef.current;
      if (socket && selectedConversation?.id && activePanel !== 'groups') {
        socket.emit('typing:stop', { conversationId: selectedConversation.id });
      }
      inputRef.current?.focus();
    }
  };

  const handleCreatePost = async () => {
    const text = postDraft.trim();
    if (!text) return;
    setIsPosting(true);
    setPostError('');
    try {
      await posts.create({ content: text, visibility: 'PUBLIC' });
      setPostDraft('');
      showToast('Post shared.');
    } catch (error: any) {
      setPostError(error?.message || 'Failed to create post');
    } finally {
      setIsPosting(false);
    }
  };

  const formatMemoTime = (date: string) => {
    const d = new Date(date);
    if (isToday(d)) return format(d, 'h:mm a');
    if (isYesterday(d)) return `Yesterday ${format(d, 'h:mm a')}`;
    return format(d, 'MMM d, h:mm a');
  };

  const associatesWithConversation = associates.map((associate) => {
    const conversation = conversations.find((c) => c.otherUser.id === associate.id) || null;
    return { associate, conversation };
  });
  const sortedAssociates = associatesWithConversation.sort((a, b) => {
    const aTime = a.conversation?.lastMemoAt
      ? new Date(a.conversation.lastMemoAt).getTime()
      : 0;
    const bTime = b.conversation?.lastMemoAt
      ? new Date(b.conversation.lastMemoAt).getTime()
      : 0;
    if (aTime !== bTime) return bTime - aTime;
    return resolveDisplayName(a.associate).localeCompare(resolveDisplayName(b.associate));
  });
  const contactSearchTerm = searchQuery.trim().toLowerCase();
  const displayAssociates = sortedAssociates.filter(({ associate }) => {
    if (!contactSearchTerm) return true;
    return (
      resolveDisplayName(associate).toLowerCase().includes(contactSearchTerm) ||
      associate.username.toLowerCase().includes(contactSearchTerm)
    );
  });
  const callConversations = conversations
    .filter((c) => c.lastMemo?.memoType === 'CALL')
    .sort((a, b) => {
      const aTime = a.lastMemoAt ? new Date(a.lastMemoAt).getTime() : 0;
      const bTime = b.lastMemoAt ? new Date(b.lastMemoAt).getTime() : 0;
      return bTime - aTime;
    });
  const displayCallConversations = callConversations.filter((conversation) => {
    if (!contactSearchTerm) return true;
    const name = resolveDisplayName(conversation.otherUser).toLowerCase();
    const username = conversation.otherUser.username.toLowerCase();
    return name.includes(contactSearchTerm) || username.includes(contactSearchTerm);
  });
  const filteredOtherContacts = externalContacts.filter((contact) => {
    if (!contactSearchTerm) return true;
    const haystack = [
      contact.name,
      contact.email ?? '',
      contact.phone ?? '',
      contact.label ?? '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(contactSearchTerm);
  });
  const showAssociates = contactFilter !== 'others';
  const showOthers = contactFilter !== 'associates';
  const selectedGroup = selectedGroupId
    ? groups.find((g) => g.id === selectedGroupId) ?? null
    : null;
  const displayGroups = groups.filter((group) => {
    if (!contactSearchTerm) return true;
    return group.name.toLowerCase().includes(contactSearchTerm);
  });
  const participantLookup = useMemo(() => {
    const map = new Map<string, User>();
    const mapById = new Map<string, User>();
    if (currentUser?.matrixUserId) {
      map.set(currentUser.matrixUserId, currentUser);
    }
    if (currentUser?.id) {
      mapById.set(currentUser.id, currentUser);
    }
    associates.forEach((user) => {
      if (user.matrixUserId) map.set(user.matrixUserId, user);
      mapById.set(user.id, user);
    });
    conversations.forEach((conversation) => {
      const user = conversation.otherUser;
      if (user?.matrixUserId) map.set(user.matrixUserId, user);
      if (user?.id) mapById.set(user.id, user);
    });
    return { byMatrix: map, byId: mapById };
  }, [currentUser, associates, conversations]);
  const resolveParticipant = (identity?: string | null, isLocal?: boolean): ParticipantInfo => {
    if (isLocal) {
      return {
        name: 'ME',
        avatar: currentUser?.avatar ?? null,
        userId: currentUser?.id ?? null,
        isLocal: true,
      };
    }
    const matrixId = resolveMatrixUserId(identity ?? undefined);
    const userId = resolveUserIdFromIdentity(identity ?? undefined);
    const user =
      (matrixId && participantLookup.byMatrix.get(matrixId)) ||
      (userId && participantLookup.byId.get(userId));
    if (user) {
      return {
        name: resolveDisplayName(user),
        avatar: user.avatar ?? null,
        userId: user.id ?? null,
        isLocal: false,
      };
    }
    return {
      name: 'Connected',
      avatar: null,
      userId: userId ?? null,
      isLocal: false,
    };
  };
  const unreadMemoCount = conversations.reduce(
    (sum, convo) => sum + (convo.unreadCount || 0),
    0
  );
  const callCount = callConversations.length;
  const groupsCount = groups.length;
  const isMessagePanel = activePanel === 'messages';
  const isCallPanel = activePanel === 'calls';
  const isStatusPanel = activePanel === 'status';
  const isGroupPanel = activePanel === 'groups';
  const memoPanelItems = [
    {
      id: 'messages' as const,
      label: 'Messages',
      icon: MessageCircle,
      count: unreadMemoCount,
    },
    {
      id: 'calls' as const,
      label: 'Calls',
      icon: Phone,
      count: callCount,
    },
    {
      id: 'status' as const,
      label: 'Status',
      icon: Send,
      count: 0,
    },
    {
      id: 'groups' as const,
      label: 'Groups',
      icon: Users,
      count: groupsCount,
    },
  ];
  const memoSearchTerm = memoSearchQuery.trim().toLowerCase();
  const visibleMemos = memoSearchTerm
    ? memos.filter((memo) =>
        (memo.content || '').toLowerCase().includes(memoSearchTerm)
      )
    : memos;
  const visibleGroupMemos = memoSearchTerm
    ? groupMemos.filter((memo) =>
        (memo.content || '').toLowerCase().includes(memoSearchTerm)
      )
    : groupMemos;

  if (!isAuthenticated) {
    return (
      <div className="h-full overflow-y-auto scrollbar-hide">
        <Card className="text-center py-12">
          <MessageCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground mb-4">Sign in to view your memos</p>
          <Button onClick={() => window.location.href = '/auth/login'}>Sign In</Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 flex flex-col">
      <audio ref={ringAudioRef} preload="auto" src="/sounds/call-beep-1s.wav" />
      <audio ref={ringOutgoingAudioRef} preload="auto" src="/sounds/call-ringback-1s.wav" />
      <div className="md:hidden h-14 shrink-0 border-b border-border bg-card/95 px-3 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMemoMenuOpen(true)}
            className="h-9 w-9 rounded-full border border-border/80 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors"
            aria-label="Open memos menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <img src="/share/iswi-linc_icon.png" alt="" className="h-14 w-14 object-contain dark:hidden" />
          <img src="/share/iswi-linc_icon_drk.png" alt="" className="hidden h-14 w-14 object-contain dark:block" />
        </div>
        <div className="min-w-0 text-right">
          <p className="text-xs font-medium text-[#30AD08]">Memos</p>
          <p className="truncate text-sm font-semibold text-foreground">
            {activePanel === 'messages'
              ? 'Messages'
              : activePanel === 'calls'
                ? 'Calls'
                : activePanel === 'groups'
                  ? 'Groups'
                  : 'Status'}
          </p>
        </div>
      </div>
      {mobileMemoMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50">
          <button
            type="button"
            aria-label="Close memos menu"
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileMemoMenuOpen(false)}
          />
          <aside className="absolute left-0 top-0 h-full w-72 bg-card border-r border-border shadow-2xl overflow-y-auto">
            <div className="p-4 space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img src="/share/iswi-linc_icon.png" alt="" className="h-10 w-10 object-contain dark:hidden" />
                  <img src="/share/iswi-linc_icon_drk.png" alt="" className="hidden h-10 w-10 object-contain dark:block" />
                  <div>
                    <p className="font-bold text-primary">Memos</p>
                    <p className="text-xs text-muted-foreground">Messages and calls</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMemoMenuOpen(false)}
                  className="h-9 w-9 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  aria-label="Close memos menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="space-y-2">
                {memoPanelItems.map((item) => {
                  const Icon = item.icon;
                  const active = activePanel === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActivePanel(item.id);
                        setShowMobileChat(false);
                        setMobileMemoMenuOpen(false);
                      }}
                      className={clsx(
                        'w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors',
                        active ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-muted'
                      )}
                    >
                      <Icon className="h-5 w-5" />
                      <span>{item.label}</span>
                      {item.count > 0 && (
                        <span className="ml-auto min-w-[18px] h-[18px] rounded-full bg-primary px-1 text-center text-[10px] font-semibold leading-[18px] text-white">
                          {item.count > 99 ? '99+' : item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
          </aside>
        </div>
      )}
      <div className="flex flex-1 min-h-0 w-full">
        {/* Icon Rail */}
          <div className="hidden md:flex w-[68px] flex-col items-center gap-3 py-4 border-r border-border bg-muted/30">
            <div className="w-10 h-10 rounded-2xl bg-white/70 dark:bg-white/10 flex items-center justify-center">
              <img src="/nav/messaging_a.png" alt="Memos" className="w-6 h-6 dark:hidden" />
              <img src="/nav/messaging_a_drk.png" alt="Memos" className="hidden w-6 h-6 dark:block" />
            </div>
            <div className="w-8 h-px bg-border" />
            <button
              type="button"
              onClick={() => setActivePanel('messages')}
              className={clsx(
                'relative p-2 rounded-lg transition',
                activePanel === 'messages'
                  ? 'bg-emerald-900/60'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              )}
              title="Messages"
            >
              <img
                src={activePanel === 'messages' ? '/nav/admin_a.png' : '/nav/admin_i.png'}
                alt="Messages"
                className={clsx('w-5 h-5', activePanel !== 'messages' && isDark && 'invert')}
              />
              {unreadMemoCount > 0 && (
                <span className="absolute -top-1 -right-1 text-[10px] bg-emerald-600 text-white rounded-full px-1.5 py-0.5">
                  {unreadMemoCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('calls')}
              className={clsx(
                'relative p-2 rounded-lg transition',
                activePanel === 'calls'
                  ? 'bg-emerald-900/60'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              )}
              title="Calls"
            >
              <Phone className="w-5 h-5" />
              {callCount > 0 && (
                <span className="absolute -top-1 -right-1 text-[10px] bg-emerald-600 text-white rounded-full px-1.5 py-0.5">
                  {callCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('status')}
              className={clsx(
                'p-2 rounded-lg transition',
                activePanel === 'status'
                  ? 'bg-emerald-900/60'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              )}
              title="Status"
            >
              <img
                src={activePanel === 'status' ? '/nav/feedback_a.png' : '/nav/feedback_w.png'}
                alt="Status"
                className="w-5 h-5"
              />
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('groups')}
              className={clsx(
                'relative p-2 rounded-lg transition',
                activePanel === 'groups'
                  ? 'bg-emerald-900/60'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              )}
              title="Groups"
            >
              {activePanel === 'groups' ? (
                <>
                  <img src="/nav/associates_a.png" alt="Groups" className="w-5 h-5 dark:hidden" />
                  <img src="/nav/associates_a_drk.png" alt="Groups" className="hidden w-5 h-5 dark:block" />
                </>
              ) : (
                <img
                  src="/nav/associates_i.png"
                  alt="Groups"
                  className={clsx('w-5 h-5', isDark && 'invert')}
                />
              )}
              {groupsCount > 0 && (
                <span className="absolute -top-1 -right-1 text-[10px] bg-emerald-600 text-white rounded-full px-1.5 py-0.5">
                  {groupsCount}
                </span>
              )}
            </button>
          </div>

        {/* Chat Area */}
          <div
            className={clsx(
              'flex-[1.5] flex flex-col order-2 max-w-none w-full min-w-0 relative',
              !showMobileChat && 'hidden md:flex'
            )}
          >
            {callBannerMessage && (
              <div className="absolute top-4 left-1/2 z-20 -translate-x-1/2 rounded-full border border-rose-400/50 bg-rose-100/90 px-4 py-2 text-xs font-semibold text-rose-900 shadow-lg">
                {callBannerMessage}
              </div>
            )}
            {isCallOpen && selectedConversation && (
              <div
                className={clsx(
                  'bg-[hsl(165,25%,6%)] border border-[hsl(165,25%,18%)] flex flex-col overflow-hidden shadow-2xl',
                  // Mobile: always fullscreen
                  'fixed inset-0 z-50 rounded-none',
                  // Desktop: sized modal (shorter, wider) or fullscreen
                  isCallFullscreen
                    ? 'md:inset-0 md:rounded-none'
                    : 'md:inset-auto md:top-[12%] md:left-1/2 md:-translate-x-1/2 md:w-[72vw] md:h-[72vh] md:rounded-2xl'
                )}
              >
                {/* ── Mobile top bar ── */}
                <div className="md:hidden flex items-center justify-between px-4 py-3 border-b border-[hsl(165,25%,18%)] shrink-0">
                  <div className="flex items-center gap-2">
                    <img src="/share/iswi-linc_icon.png" alt="" className="w-6 h-6 rounded" />
                    <div>
                      <p className="text-sm font-semibold text-[hsl(152,81%,96%)] leading-tight">
                        {resolveDisplayName(selectedConversation.otherUser)}
                      </p>
                      <p className="text-[10px] text-[hsl(149,45%,60%)]">
                        {callMode === 'video' ? 'Video Call' : 'Voice Call'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="flex rounded-full border border-[hsl(165,25%,18%)] overflow-hidden text-[10px]">
                      <button type="button" onClick={() => switchCallMode('voice')} className={clsx('px-3 py-1.5 transition', callMode === 'voice' ? 'bg-[#30AD08] text-white' : 'text-[hsl(149,45%,60%)] hover:bg-[hsl(165,25%,12%)]')}>Voice</button>
                      <button type="button" onClick={() => switchCallMode('video')} className={clsx('px-3 py-1.5 transition', callMode === 'video' ? 'bg-[#30AD08] text-white' : 'text-[hsl(149,45%,60%)] hover:bg-[hsl(165,25%,12%)]')}>Video</button>
                    </div>
                    <button type="button" onClick={() => setIsCallFullscreen(p => !p)} className="p-1.5 rounded-full text-[hsl(149,45%,60%)] hover:bg-[hsl(165,25%,12%)] transition">
                      {isCallFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* ── Content row (video + desktop panel) ── */}
                <div className="flex flex-1 min-h-0 flex-col md:flex-row">
                <div className="relative flex-1 bg-black min-h-0">
                  {showMediaPermissionPrompt && (
                    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 px-6">
                      <div className="w-full max-w-sm rounded-2xl border border-[hsl(165,25%,18%)] bg-[hsl(165,25%,6%)]/95 p-5 text-[hsl(152,81%,96%)] shadow-2xl">
                        <div className="text-xs uppercase tracking-[0.3em] text-[hsl(149,45%,60%)]">
                          Permissions Required
                        </div>
                        <div className="mt-2 text-sm text-[hsl(152,81%,96%)]">
                          Tap below to allow {callMode === 'video' ? 'camera and microphone' : 'microphone'} access.
                        </div>
                        {mediaPermissionError && (
                          <div className="mt-3 rounded-xl border border-rose-400/30 bg-rose-950/40 px-3 py-2 text-xs text-rose-100">
                            {mediaPermissionError}
                          </div>
                        )}
                        <div className="mt-4 flex gap-2">
                          <button
                            type="button"
                            disabled={isRequestingMediaPermission}
                            onClick={async () => {
                              const ok = await requestMediaPermissions(callMode);
                              if (!ok) return;
                              markCallMediaPromptSeen();
                              setShowMediaPermissionPrompt(false);
                              setCallConnectEnabled(true);
                            }}
                            className={clsx(
                              'flex-1 rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] transition',
                              isRequestingMediaPermission
                                ? 'bg-[hsl(165,25%,12%)] text-[hsl(149,45%,60%)]'
                                : 'bg-[#30AD08] text-white hover:bg-[#278F07]'
                            )}
                          >
                            {isRequestingMediaPermission ? 'Requesting…' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              markCallMediaPromptSeen();
                              setShowMediaPermissionPrompt(false);
                              setCallBannerMessage('Call not connected yet. Tap "Enable Media" to join.');
                              window.setTimeout(() => setCallBannerMessage(null), 5000);
                            }}
                            className="rounded-full border border-[hsl(165,25%,18%)] bg-[hsl(165,25%,12%)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[hsl(152,81%,96%)] hover:bg-[hsl(165,25%,16%)]"
                          >
                            Not Now
                          </button>
                        </div>
                        <div className="mt-3 text-[11px] text-[hsl(149,45%,60%)]">
                          If you don’t see a prompt, you may need HTTPS on mobile or to enable permissions in browser settings.
                        </div>
                      </div>
                    </div>
                  )}
                  {callSession ? (
                    <LiveKitRoom
                      token={callSession.token}
                      serverUrl={callSession.url}
                      connect={callConnectEnabled}
                      room={callRoomInstance ?? undefined}
                      options={{
                        adaptiveStream: true,
                        dynacast: true,
                        audioCaptureDefaults: {
                          echoCancellation: true,
                          noiseSuppression: true,
                          autoGainControl: true,
                        },
                        videoCaptureDefaults: isProbablyMobile
                          ? { resolution: { width: 640, height: 360 } }
                          : { resolution: { width: 1280, height: 720 } },
                        reconnectPolicy: {
                          nextRetryDelayInMs: (context) => {
                            if (context.retryCount >= 3) return null;
                            return Math.min(1000 * (context.retryCount + 1), 3000);
                          },
                        },
                      }}
                      data-lk-theme="default"
                      className="absolute inset-0 z-0"
                      onConnected={() => {
                        const room = callRoomRef.current;
                        if (!room?.localParticipant) return;
                        room.localParticipant.setMicrophoneEnabled(!isMicMuted);
                        const shouldEnableCamera = callMode === 'video' && !isCameraOff;
                        enableCamera(shouldEnableCamera);
                      }}
                      onDisconnected={() => {
                        setCallBannerMessage('Call disconnected.');
                        window.setTimeout(() => setCallBannerMessage(null), 5000);
                        callRoomRef.current = null;
                        closeCall({ notifyPeer: false });
                      }}
                      onError={(error) => {
                        const details = String((error as any)?.message || '').trim();
                        const lowered = details.toLowerCase();
                        let message = details
                          ? `LiveKit connection failed: ${details}`
                          : 'LiveKit connection failed. Check your server URL and credentials.';
                        if (lowered.includes('websocket got closed during a (re)connection attempt')) {
                          message =
                            'Call signaling failed: websocket closed during connect. This is usually a LiveKit token/key-secret mismatch or a proxy blocking websocket upgrades.';
                        }
                        console.error('LiveKit onError:', error);
                        setCallRuntimeError(message);
                        setCallBannerMessage(message);
                        window.setTimeout(() => setCallBannerMessage(null), 7000);
                        setCallConnectEnabled(false);
                      }}
                    >
                      <RoomAudioRenderer />
                      <CallStage mode={callMode} resolveParticipant={resolveParticipant} />
                    </LiveKitRoom>
                  ) : (
                    <div className="h-full flex items-center justify-center text-emerald-100/70">
                      Select a conversation to start a call.
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                  <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-[hsl(164,27%,8%)]/90 border border-[hsl(165,25%,18%)] rounded-full px-5 py-3 shadow-xl backdrop-blur-sm">
                    <button
                      type="button"
                      onClick={toggleMic}
                      className={clsx(
                        'pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full border text-white transition',
                        isMicMuted
                          ? 'bg-rose-600/80 border-rose-400/60'
                          : 'bg-[hsl(165,25%,12%)] border-[hsl(165,25%,22%)] hover:bg-[hsl(165,25%,16%)]'
                      )}
                      title={isMicMuted ? 'Unmute' : 'Mute'}
                    >
                      {isMicMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                    </button>
                    <button
                      type="button"
                      onClick={toggleCamera}
                      className={clsx(
                        'pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full border text-white transition',
                        isCameraOff
                          ? 'bg-rose-600/80 border-rose-400/60'
                          : 'bg-[hsl(165,25%,12%)] border-[hsl(165,25%,22%)] hover:bg-[hsl(165,25%,16%)]'
                      )}
                      title={isCameraOff ? 'Camera On' : 'Camera Off'}
                    >
                      {isCameraOff ? <VideoOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
                    </button>
                    <button
                      type="button"
                      onClick={toggleScreenShare}
                      className={clsx(
                        'pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full border text-white transition',
                        isScreenSharing
                          ? 'bg-[#30AD08]/80 border-[#30AD08]/60'
                          : 'bg-[hsl(165,25%,12%)] border-[hsl(165,25%,22%)] hover:bg-[hsl(165,25%,16%)]'
                      )}
                      title={isScreenSharing ? 'Stop Sharing' : 'Share Screen'}
                    >
                      {isScreenSharing ? <ScreenShareOff className="h-5 w-5" /> : <ScreenShare className="h-5 w-5" />}
                    </button>
                    {/* Mobile-only end call */}
                    <div className="w-px h-8 bg-[hsl(165,25%,18%)] md:hidden" />
                    <button
                      type="button"
                      onClick={() => closeCall()}
                      className="md:hidden pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-600 hover:bg-rose-500 text-white transition"
                      title="End Call"
                    >
                      <PhoneOff className="h-5 w-5" />
                    </button>
                  </div>
                  {callAuthError && (
                    <div className="absolute top-4 right-4 bg-rose-600/90 text-white text-xs px-3 py-2 rounded-lg">
                      {callAuthError}
                    </div>
                  )}
                  {callRuntimeError && !callAuthError && (
                    <div className="absolute top-4 right-4 bg-rose-600/90 text-white text-xs px-3 py-2 rounded-lg">
                      {callRuntimeError}
                    </div>
                  )}
                  {!callConnectEnabled && callSession && !showMediaPermissionPrompt && (
                    <button
                      type="button"
                      onClick={() => setShowMediaPermissionPrompt(true)}
                      className="absolute top-4 left-4 z-20 rounded-full border border-[hsl(165,25%,18%)] bg-[hsl(165,25%,12%)] px-3 py-2 text-xs font-semibold text-[hsl(152,81%,96%)] hover:bg-[hsl(165,25%,16%)]"
                    >
                      Enable Media
                    </button>
                  )}
                  {isCallAuthLoading && (
                    <div className="absolute top-4 left-4 bg-[hsl(165,25%,12%)] text-[hsl(152,81%,96%)] text-xs px-3 py-2 rounded-lg">
                      Syncing your session…
                    </div>
                  )}
                </div>

                {/* ── Desktop right panel ── */}
                <div className="hidden md:flex flex-col w-64 border-l border-[hsl(165,25%,18%)] bg-[hsl(164,27%,8%)] p-5 shrink-0">
                  <div className="flex items-center gap-2 mb-6">
                    <img src="/share/iswi-linc_icon.png" alt="" className="w-7 h-7 rounded" />
                    <span className="font-bold text-sm text-[hsl(152,81%,96%)]">Iswi Memos</span>
                  </div>
                  <div className="flex flex-col items-center text-center flex-1 justify-center gap-3">
                    <Avatar
                      userId={selectedConversation.otherUser.id ?? null}
                      src={selectedConversation.otherUser.avatar}
                      name={resolveDisplayName(selectedConversation.otherUser)}
                      size="xl"
                      className="w-20 h-20"
                    />
                    <div>
                      <h2 className="font-semibold text-[hsl(152,81%,96%)]">
                        {resolveDisplayName(selectedConversation.otherUser)}
                      </h2>
                      <p className="text-xs text-[hsl(149,45%,60%)] mt-0.5">
                        {callMode === 'video' ? 'Video Call' : 'Voice Call'}
                      </p>
                    </div>
                    <p className="text-xs text-[hsl(149,35%,48%)]">Waiting for others to join…</p>
                    {callRoomId && (
                      <p className="text-[10px] font-mono text-[hsl(149,30%,42%)] break-all px-2">{callRoomId}</p>
                    )}
                  </div>
                  <div className="space-y-2 mt-auto">
                    <div className="flex rounded-xl border border-[hsl(165,25%,18%)] overflow-hidden text-xs">
                      <button type="button" onClick={() => switchCallMode('voice')} className={clsx('flex-1 py-2 font-medium transition', callMode === 'voice' ? 'bg-[#30AD08] text-white' : 'text-[hsl(149,45%,60%)] hover:bg-[hsl(165,25%,12%)]')}>Voice</button>
                      <button type="button" onClick={() => switchCallMode('video')} className={clsx('flex-1 py-2 font-medium transition', callMode === 'video' ? 'bg-[#30AD08] text-white' : 'text-[hsl(149,45%,60%)] hover:bg-[hsl(165,25%,12%)]')}>Video</button>
                    </div>
                    <button type="button" onClick={() => setIsCallFullscreen(p => !p)} className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs text-[hsl(149,45%,60%)] border border-[hsl(165,25%,18%)] hover:bg-[hsl(165,25%,12%)] transition">
                      {isCallFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                      {isCallFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                    </button>
                    <button type="button" onClick={() => closeCall()} className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium bg-rose-600 hover:bg-rose-500 text-white transition">
                      <PhoneOff className="h-4 w-4" /> End Call
                    </button>
                  </div>
                </div>

                </div>{/* end content row */}
              </div>
            )}

            {isMessagePanel && selectedConversation && (
              <>
                {/* Chat Header */}
                <div className="flex items-center justify-between p-4 border-b border-border">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setShowMobileChat(false)}
                      className="md:hidden p-2 -ml-2 text-muted-foreground hover:text-foreground"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <Avatar
                      userId={selectedConversation.otherUser.id ?? null}
                      src={selectedConversation.otherUser.avatar}
                      name={resolveDisplayName(selectedConversation.otherUser)}
                      size="md"
                    />
                    <div>
                      <h2 className="font-semibold text-foreground">
                        {resolveDisplayName(selectedConversation.otherUser)}
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        @{selectedConversation.otherUser.username}
                      </p>
                      {isOtherTyping && (
                        <p className="text-xs text-muted-foreground">Typing...</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative hidden sm:block">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <input
                        type="text"
                        value={memoSearchQuery}
                        onChange={(e) => setMemoSearchQuery(e.target.value)}
                        placeholder="Search memos"
                        className="input-field pl-9 py-1.5 text-sm w-48 !bg-[#DCEAE0] dark:!bg-input"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        selectedConversation && openCall(selectedConversation, 'voice')
                      }
                      className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
                      title="Start voice call"
                    >
                      <Phone className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        selectedConversation && openCall(selectedConversation, 'video')
                      }
                      className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
                      title="Start video call"
                    >
                      <Video className="w-5 h-5" />
                    </button>
                    <button className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg">
                      <MoreVertical className="w-5 h-5" />
                    </button>
                  </div>
                </div>

	                {/* Memos */}
	                <div
	                  className="relative flex-1 overflow-y-auto scrollbar-hide p-4 space-y-4"
	                  style={patternBgStyle}
	                >
	                  {isMemosLoading ? (
	                    <div className="flex items-center justify-center h-full">
	                      <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
                    </div>
                  ) : memosError ? (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                      <p className="text-destructive text-sm font-medium mb-2">Unable to load memos</p>
                      <p className="text-muted-foreground text-sm">{memosError}</p>
                    </div>
                  ) : memos.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                      <Avatar
                        userId={selectedConversation.otherUser.id ?? null}
                        src={selectedConversation.otherUser.avatar}
                      name={resolveDisplayName(selectedConversation.otherUser)}
                        size="xl"
                        className="mb-4"
                      />
                      <h3 className="font-semibold text-foreground mb-1">
                        {resolveDisplayName(selectedConversation.otherUser)}
                      </h3>
                      <p className="text-muted-foreground text-sm">
                        Start your memo thread with{' '}
                        {resolveDisplayName(selectedConversation.otherUser)}
                      </p>
                    </div>
                  ) : (
                    <>
                      {visibleMemos.map((memo, index, list) => {
                        const isOwn = memo.sender.id === currentUser?.id;
                        const showAvatar =
                          !isOwn &&
                          (index === 0 ||
                            list[index - 1].sender.id !== memo.sender.id);

                        return (
                          <div
                            key={memo.id}
                            className={clsx(
                              'flex items-end gap-2',
                              isOwn && 'flex-row-reverse'
                            )}
                          >
                            {showAvatar ? (
                              <Avatar
                                src={memo.sender.avatar}
                                name={resolveDisplayName(memo.sender)}
                                size="sm"
                              />
                            ) : (
                              !isOwn && <div className="w-8" />
                            )}
                              <div
                                className={clsx(
                                  'max-w-[70%] px-4 py-2 rounded-2xl',
                                  isOwn
                                    ? 'bg-emerald-950/70 text-emerald-50 rounded-br-md'
                                    : 'bg-emerald-800/70 text-emerald-50 rounded-bl-md'
                                )}
                              >
                                {stripRepostMarker(memo.content) ? (
                                  <p>{stripRepostMarker(memo.content)}</p>
                                ) : null}
                                {(() => {
                                  const repostUrl = parseRepostUrl(memo.content);
                                  if (!repostUrl) return null;
                                  try {
                                    const u = new URL(repostUrl);
                                    const parts = u.pathname.split('/').filter(Boolean);
                                    if (parts[0] !== 'the-floor' || parts[1] !== 'watch' || !parts[2]) return null;
                                    const vidId = parts[2];
                                    const video = repostVideos[vidId];
                                    if (!video) return null;
                                    const thumb =
                                      video.thumbnailUrl || '/thumbnails/thumb_2.png';
                                    return (
                                      <div className="mt-2">
                                        <a href={repostUrl} className="block">
                                          <div className="relative aspect-video rounded-lg overflow-hidden bg-black/70">
                                            <img src={thumb} alt="Video thumbnail" className="w-full h-full object-cover" />
                                            <div className="absolute inset-0 flex items-center justify-center">
                                              <div className="rounded-full bg-black/60 px-3 py-2 text-xs text-white">Watch video</div>
                                            </div>
                                          </div>
                                        </a>
                                      </div>
                                    );
                                  } catch {
                                    return null;
                                  }
                                })()}
                              {memo.mediaUrls.length > 0 && (() => {
                                const apiOrigin = API_URL.replace(/\/api\/v1$/, '');
                                const resolveUrl = (raw: string) =>
                                  raw.startsWith('http') || raw.startsWith('data:')
                                    ? raw
                                    : `${apiOrigin}${raw.startsWith('/') ? '' : '/'}${raw}`;
                                const inferType = (url: string) => {
                                  const lower = url.toLowerCase();
                                  if (lower.startsWith('data:image/')) return 'image';
                                  if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.gif') || lower.endsWith('.webp')) return 'image';
                                  if (lower.endsWith('.mp4') || lower.endsWith('.webm') || lower.endsWith('.mov')) return 'video';
                                  if (lower.endsWith('.mp3') || lower.endsWith('.wav') || lower.endsWith('.ogg')) return 'audio';
                                  return '';
                                };
                                const entries = memo.mediaUrls.map((raw, idx) => {
                                  const src = resolveUrl(raw);
                                  const type = memo.mediaTypes[idx] || inferType(src);
                                  return { src, type };
                                });
                                const imageItems = entries.filter((e) => String(e.type).startsWith('image')).map((e) => ({ src: e.src }));
                                const otherItems = entries.filter((e) => !String(e.type).startsWith('image'));

                                return (
                                  <div className="mt-2 space-y-2">
                                    {imageItems.length > 0 && (
                                      <ImageGroup images={imageItems} />
                                    )}
                                    {otherItems.map((item, idx) => {
                                      if (String(item.type).startsWith('video')) {
                                        return (
                                          <video
                                            key={`${memo.id}-video-${idx}`}
                                            src={item.src}
                                            controls
                                            className="rounded-lg max-w-full"
                                          />
                                        );
                                      }
                                      if (String(item.type).startsWith('audio')) {
                                        return (
                                          <audio
                                            key={`${memo.id}-audio-${idx}`}
                                            src={item.src}
                                            controls
                                            className="w-full"
                                          />
                                        );
                                      }
                                      return (
                                        <a
                                          key={`${memo.id}-file-${idx}`}
                                          href={item.src}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-xs underline"
                                        >
                                          Open attachment
                                        </a>
                                      );
                                    })}
                                  </div>
                                );
                              })()}
                                <div
                                  className={clsx(
                                    'flex items-center gap-1 mt-1 text-xs',
                                    isOwn ? 'text-emerald-100/70' : 'text-emerald-100/70'
                                  )}
                                >
                                <span>{formatMemoTime(memo.createdAt)}</span>
                                {isOwn && (
                                  memo.isRead ? (
                                    <CheckCheck className="w-3 h-3" />
                                  ) : (
                                    <Check className="w-3 h-3" />
                                  )
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {memoSearchTerm && visibleMemos.length === 0 && (
                        <p className="text-sm text-muted-foreground text-center py-8">
                          No memos match your search.
                        </p>
                      )}
                      <div ref={memosEndRef} />
                    </>
                  )}
                </div>

                {/* Memo Input */}
                <form
                  onSubmit={handleSendMemo}
                  className="p-4 border-t border-border"
                >
                  {attachments.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-2">
                      {attachments.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground"
                        >
                          <span className="truncate max-w-[160px]">{item.file.name}</span>
                          <button
                            type="button"
                            className="text-foreground/60 hover:text-foreground"
                            onClick={() => removeAttachment(item.id)}
                          >
                            x
                          </button>
                        </div>
                      ))}
                    </div>
	                  )}
	                  <div className="flex items-center gap-2">
	                      <input
	                        ref={imageInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => addAttachment(e.target.files, 'image')}
                      />
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={(e) => addAttachment(e.target.files, 'video')}
                    />
                    <input
                      ref={audioInputRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => addAttachment(e.target.files, 'audio')}
                    />
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => addAttachment(e.target.files, 'camera')}
                    />
                    <input
                      ref={documentInputRef}
                      type="file"
                      multiple
                      accept="application/*,text/*,image/*,video/*,audio/*"
	                      className="hidden"
	                      onChange={handleDocumentSelect}
	                    />
	                    <div className="flex flex-col gap-2 w-full sm:flex-row sm:items-center sm:gap-2">
	                      {/* On mobile: input+send on its own row above the action icons */}
	                      <div className="flex items-center gap-2 order-1 sm:order-2 sm:flex-1">
	                        <input
	                          ref={inputRef}
	                          type="text"
	                          value={newMemo}
	                          onChange={(e) => {
	                            setNewMemo(e.target.value);
	                            emitTyping();
	                          }}
	                          placeholder="Type a memo..."
	                          className="input-field flex-1 py-2"
	                        />
	                        <Button
	                          type="submit"
	                          disabled={(!newMemo.trim() && attachments.length === 0) || isSending}
	                          size="sm"
	                        >
	                          <Send className="w-4 h-4" />
	                        </Button>
	                      </div>

	                      <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide order-2 sm:order-1">
	                        <button
	                          type="button"
	                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
	                          onClick={() => imageInputRef.current?.click()}
	                        >
	                          <ImageIcon className="w-5 h-5" />
	                        </button>
	                        <button
	                          type="button"
	                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
	                          onClick={() => videoInputRef.current?.click()}
	                        >
	                          <Video className="w-5 h-5" />
	                        </button>
	                        <button
	                          type="button"
	                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
	                          onClick={() => audioInputRef.current?.click()}
	                        >
	                          <Mic className="w-5 h-5" />
	                        </button>
	                        <button
	                          type="button"
	                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
	                          onClick={() => cameraInputRef.current?.click()}
	                        >
	                          <Camera className="w-5 h-5" />
	                        </button>
	                        <button
	                          type="button"
	                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
	                        >
	                          <Smile className="w-5 h-5" />
	                        </button>
	                      </div>
	                    </div>
	                  </div>
	                </form>
	              </>
	            )}

            {isGroupPanel && selectedGroup && (
              <>
                <div className="flex items-center justify-between p-4 border-b border-border">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setShowMobileChat(false)}
                      className="md:hidden p-2 -ml-2 text-muted-foreground hover:text-foreground"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <Avatar src={selectedGroup.avatar} name={selectedGroup.name} size="md" />
                    <div>
                      <h2 className="font-semibold text-foreground">{selectedGroup.name}</h2>
                      <p className="text-sm text-muted-foreground">
                        {selectedGroup.memberCount} members
                      </p>
                    </div>
                  </div>
                  <div className="relative hidden sm:block">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                      type="text"
                      value={memoSearchQuery}
                      onChange={(e) => setMemoSearchQuery(e.target.value)}
                      placeholder="Search memos"
                      className="input-field pl-9 py-1.5 text-sm w-48 !bg-[#DCEAE0] dark:!bg-input"
                    />
                  </div>
                </div>

	                <div
	                  className="relative flex-1 overflow-y-auto scrollbar-hide p-4 space-y-4"
	                  style={patternBgStyle}
	                >
	                  {isGroupMemosLoading ? (
	                    <div className="flex items-center justify-center h-full">
	                      <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
                    </div>
                  ) : groupMemosError ? (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                      <p className="text-destructive text-sm font-medium mb-2">Unable to load group memos</p>
                      <p className="text-muted-foreground text-sm">{groupMemosError}</p>
                    </div>
                  ) : groupMemos.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                      <Avatar src={selectedGroup.avatar} name={selectedGroup.name} size="xl" className="mb-4" />
                      <h3 className="font-semibold text-foreground mb-1">{selectedGroup.name}</h3>
                      <p className="text-muted-foreground text-sm">
                        Start the conversation with your group.
                      </p>
                    </div>
                  ) : (
                    <>
                      {visibleGroupMemos.map((memo, index, list) => {
                        const isOwn = memo.sender.id === currentUser?.id;
                        const showAvatar =
                          !isOwn &&
                          (index === 0 || list[index - 1].sender.id !== memo.sender.id);

                        return (
                          <div
                            key={memo.id}
                            className={clsx('flex items-end gap-2', isOwn && 'flex-row-reverse')}
                          >
                            {showAvatar ? (
                              <Avatar
                                userId={memo.sender.id ?? null}
                                src={memo.sender.avatar}
                                name={resolveDisplayName(memo.sender)}
                                size="sm"
                              />
                            ) : (
                              !isOwn && <div className="w-8" />
                            )}
                            <div
                              className={clsx(
                                'max-w-[70%] px-4 py-2 rounded-2xl',
                                isOwn
                                  ? 'bg-emerald-950/70 text-emerald-50 rounded-br-md'
                                  : 'bg-emerald-800/70 text-emerald-50 rounded-bl-md'
                              )}
                            >
                              {stripRepostMarker(memo.content) ? (
                                <p>{stripRepostMarker(memo.content)}</p>
                              ) : null}
                              {memo.mediaUrls.length > 0 && (() => {
                                const apiOrigin = API_URL.replace(/\/api\/v1$/, '');
                                const resolveUrl = (raw: string) =>
                                  raw.startsWith('http') || raw.startsWith('data:')
                                    ? raw
                                    : `${apiOrigin}${raw.startsWith('/') ? '' : '/'}${raw}`;
                                const inferType = (url: string) => {
                                  const lower = url.toLowerCase();
                                  if (lower.startsWith('data:image/')) return 'image';
                                  if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.gif') || lower.endsWith('.webp')) return 'image';
                                  if (lower.endsWith('.mp4') || lower.endsWith('.webm') || lower.endsWith('.mov')) return 'video';
                                  if (lower.endsWith('.mp3') || lower.endsWith('.wav') || lower.endsWith('.ogg')) return 'audio';
                                  return '';
                                };
                                const entries = memo.mediaUrls.map((raw, idx) => {
                                  const src = resolveUrl(raw);
                                  const type = memo.mediaTypes[idx] || inferType(src);
                                  return { src, type };
                                });
                                const imageItems = entries.filter((e) => String(e.type).startsWith('image')).map((e) => ({ src: e.src }));
                                const otherItems = entries.filter((e) => !String(e.type).startsWith('image'));

                                return (
                                  <div className="mt-2 space-y-2">
                                    {imageItems.length > 0 && (
                                      <ImageGroup images={imageItems} />
                                    )}
                                    {otherItems.map((item, idx) => {
                                      if (String(item.type).startsWith('video')) {
                                        return (
                                          <video
                                            key={`${memo.id}-video-${idx}`}
                                            src={item.src}
                                            controls
                                            className="rounded-lg max-w-full"
                                          />
                                        );
                                      }
                                      if (String(item.type).startsWith('audio')) {
                                        return (
                                          <audio
                                            key={`${memo.id}-audio-${idx}`}
                                            src={item.src}
                                            controls
                                            className="w-full"
                                          />
                                        );
                                      }
                                      return (
                                        <a
                                          key={`${memo.id}-file-${idx}`}
                                          href={item.src}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-xs underline"
                                        >
                                          Open attachment
                                        </a>
                                      );
                                    })}
                                  </div>
                                );
                              })()}
                              <div className="flex items-center gap-1 mt-1 text-xs text-emerald-100/70">
                                <span>{formatMemoTime(memo.createdAt)}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {memoSearchTerm && visibleGroupMemos.length === 0 && (
                        <p className="text-sm text-muted-foreground text-center py-8">
                          No memos match your search.
                        </p>
                      )}
                      <div ref={memosEndRef} />
                    </>
                  )}
                </div>

                {/* Memo Input */}
	                <form onSubmit={handleSendMemo} className="p-4 border-t border-border">
                  {attachments.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-2">
                      {attachments.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground"
                        >
                          <span className="truncate max-w-[160px]">{item.file.name}</span>
                          <button
                            type="button"
                            className="text-foreground/60 hover:text-foreground"
                            onClick={() => removeAttachment(item.id)}
                          >
                            x
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
	                  <div className="flex items-center gap-2">
	                    <input
	                      ref={imageInputRef}
	                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => addAttachment(e.target.files, 'image')}
                    />
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={(e) => addAttachment(e.target.files, 'video')}
                    />
                    <input
                      ref={audioInputRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => addAttachment(e.target.files, 'audio')}
                    />
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => addAttachment(e.target.files, 'camera')}
                    />
                    <input
                      ref={documentInputRef}
                      type="file"
                      multiple
                      accept="application/*,text/*,image/*,video/*,audio/*"
	                      className="hidden"
	                      onChange={handleDocumentSelect}
	                    />
	                    <div className="flex flex-col gap-2 w-full sm:flex-row sm:items-center sm:gap-2">
	                      <div className="flex items-center gap-2 order-1 sm:order-2 sm:flex-1">
	                        <input
	                          ref={inputRef}
	                          type="text"
	                          value={newMemo}
	                          onChange={(e) => setNewMemo(e.target.value)}
	                          placeholder="Type a memo..."
	                          className="input-field flex-1 py-2"
	                        />
	                        <Button
	                          type="submit"
	                          disabled={(!newMemo.trim() && attachments.length === 0) || isSending}
	                          size="sm"
	                        >
	                          <Send className="w-4 h-4" />
	                        </Button>
	                      </div>
	                      <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide order-2 sm:order-1">
	                        <button
	                          type="button"
	                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
	                          onClick={() => imageInputRef.current?.click()}
	                        >
	                          <ImageIcon className="w-5 h-5" />
	                        </button>
	                        <button
	                          type="button"
	                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
	                          onClick={() => videoInputRef.current?.click()}
	                        >
	                          <Video className="w-5 h-5" />
	                        </button>
	                        <button
	                          type="button"
	                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
	                          onClick={() => audioInputRef.current?.click()}
	                        >
	                          <Mic className="w-5 h-5" />
	                        </button>
	                        <button
	                          type="button"
	                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
	                          onClick={() => cameraInputRef.current?.click()}
	                        >
	                          <Camera className="w-5 h-5" />
	                        </button>
	                        <button
	                          type="button"
	                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
	                        >
	                          <Smile className="w-5 h-5" />
	                        </button>
	                      </div>
	                    </div>
	                  </div>
	                </form>
	              </>
		            )}
	
	            {isCallPanel && (
	              <div className="relative flex-1 flex flex-col items-center justify-center text-center p-8" style={patternBgStyle}>
	                <div className="max-w-xl w-full space-y-4">
	                  <h2 className="text-2xl font-semibold text-foreground">Call Center</h2>
	                  <p className="text-muted-foreground">
                    Start a new call with an associate or dial a Matrix ID directly.
                  </p>
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                    <Button type="button" onClick={() => handleOpenCallPicker(pendingCallMode)}>
                      Start Call
                    </Button>
                    <Button type="button" variant="secondary" onClick={() => setIsNetworkCallOpen(true)}>
                      Network Call
                    </Button>
                  </div>
                  <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                    <button
                      type="button"
                      onClick={() => setPendingCallMode('voice')}
                      className={clsx(
                        'px-3 py-1 rounded-full border',
                        pendingCallMode === 'voice'
                          ? 'border-emerald-500 text-emerald-600'
                          : 'border-border'
                      )}
                    >
                      Voice
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingCallMode('video')}
                      className={clsx(
                        'px-3 py-1 rounded-full border',
                        pendingCallMode === 'video'
                          ? 'border-emerald-500 text-emerald-600'
                          : 'border-border'
                      )}
                    >
                      Video
                    </button>
                  </div>
                </div>
              </div>
	            )}
	
	            {isStatusPanel && (
	              <div className="relative flex-1 flex flex-col items-center justify-center text-center p-8" style={patternBgStyle}>
	                <div className="w-full max-w-2xl text-left space-y-4">
	                  <h2 className="text-2xl font-semibold text-foreground">Create a Post</h2>
	                  <Card className="p-4 space-y-3">
                    <textarea
                      value={postDraft}
                      onChange={(e) => setPostDraft(e.target.value)}
                      placeholder="Share an update..."
                      className="w-full min-h-[120px] bg-transparent outline-none resize-none text-foreground"
                    />
                    {postError && <p className="text-sm text-rose-500">{postError}</p>}
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        onClick={handleCreatePost}
                        disabled={!postDraft.trim() || isPosting}
                      >
                        {isPosting ? 'Posting...' : 'Post'}
                      </Button>
                    </div>
                  </Card>
                </div>
              </div>
	            )}
	
	            {isMessagePanel && !selectedConversation && (
	              <div className="relative flex-1 flex flex-col items-center justify-center text-center p-8" style={patternBgStyle}>
	                <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center mb-4">
	                  <img
	                    src="/nav/messaging_i.png"
                    alt="Memos"
                    className="w-10 h-10 block dark:hidden"
                  />
                  <img
                    src="/nav/messaging_iw.png"
                    alt="Memos"
                    className="w-10 h-10 hidden dark:block"
                  />
                </div>
                <h2 className="text-xl font-semibold text-foreground mb-2">
                  Your Memos
                </h2>
                <p className="text-muted-foreground max-w-sm mb-6">
                  Select a conversation to start a memo thread or find someone new to chat with.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 mb-6">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setIsContactDialogOpen(true)}
                  >
                    <UserPlus className="w-4 h-4 mr-2" />
                    Add Contact
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => documentInputRef.current?.click()}
                  >
                    <Paperclip className="w-4 h-4 mr-2" />
                    Send Document
                  </Button>
                </div>
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={clsx(
                    'max-w-2xl w-full rounded-2xl border border-dashed px-6 py-6 text-center transition-colors',
                    isDragActive
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-muted/20'
                  )}
                >
                  <p className="text-sm text-muted-foreground">
                    Drag and drop documents or media here, or paste a URL below to preview.
                  </p>
                  <div className="mt-4 flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={shareUrl}
                      onChange={(e) => handleShareUrlChange(e.target.value)}
                      placeholder="Paste a URL to preview..."
                      className="input-field flex-1 py-2"
                    />
                    <Button type="button" variant="secondary" onClick={handleShareUrlSubmit}>
                      Share URL
                    </Button>
                  </div>
                  {sharePreview && (
                    <div className="mt-4 rounded-xl border border-border bg-card p-3 text-left">
                      {isPreviewImage(sharePreview) ? (
                        <img src={sharePreview} alt="Preview" className="w-full max-h-48 object-cover rounded-lg" />
                      ) : isPreviewVideo(sharePreview) ? (
                        <video src={sharePreview} controls className="w-full max-h-48 rounded-lg" />
                      ) : (
                        <div className="text-sm text-foreground break-all">{sharePreview}</div>
                      )}
                      {shareFileName && (
                        <p className="text-xs text-muted-foreground mt-2">{shareFileName}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
	            )}
	
	            {isGroupPanel && !selectedGroup && (
	              <div className="relative flex-1 flex flex-col items-center justify-center text-center p-8" style={patternBgStyle}>
	                <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center mb-4">
	                  <img
	                    src="/nav/associates_i.png"
                    alt="Groups"
                    className={clsx('w-10 h-10', isDark && 'invert')}
                  />
                </div>
                <h2 className="text-xl font-semibold text-foreground mb-2">Your Groups</h2>
                <p className="text-muted-foreground max-w-sm mb-6">
                  Select a group to start chatting together.
                </p>
              </div>
            )}
          </div>

        {/* Contacts Panel */}
        <div
          className={clsx(
            'w-full md:w-80 border-l border-border bg-muted/20 flex flex-col order-3',
            showMobileChat && 'hidden md:flex'
          )}
        >
          {/* Header */}
          <div className="p-4 border-b border-border">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-foreground">
                {activePanel === 'messages'
                  ? 'Messages'
                  : activePanel === 'calls'
                    ? 'Calls'
                    : activePanel === 'groups'
                      ? 'Groups'
                      : 'Status'}
              </h2>
              {activePanel === 'messages' && (
                <button
                  className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
                  onClick={() => setIsContactDialogOpen(true)}
                >
                  <UserPlus className="w-5 h-5" />
                </button>
              )}
            </div>
            {activePanel !== 'status' && (
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input-field pl-10 py-2 !bg-[#DCEAE0] dark:!bg-input"
                />
              </div>
            )}
            {activePanel === 'messages' && (
              <div className="flex gap-2">
                {(['all', 'associates', 'others'] as const).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setContactFilter(filter)}
                    className={clsx(
                      'px-3 py-1 rounded-full text-xs font-medium transition',
                      contactFilter === filter
                        ? 'bg-[#30AD08]/15 text-[#30AD08]'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                    )}
                  >
                    {filter === 'all' ? 'All' : filter === 'associates' ? 'Associates' : 'Other'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Contacts */}
          <div className="flex-1 overflow-y-auto scrollbar-hide p-3 space-y-4">
            {activePanel === 'messages' && (
              <>
                {showAssociates && (
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
                      Recent Chats
                    </p>
                    {isAssociatesLoading ? (
                      <p className="text-sm text-muted-foreground">Loading contacts...</p>
                    ) : displayAssociates.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No associates found.</p>
                    ) : (
                      displayAssociates.map(({ associate, conversation }) => (
                        <button
                          key={associate.id}
                          onClick={() => handleSelectAssociate(associate)}
                          className={clsx(
                            'w-full my-0.5 flex items-center gap-3 p-3 rounded-xl transition-all border bg-card border-transparent dark:bg-transparent dark:border-white/70',
                            selectedConversation?.id === conversation?.id
                              ? isDark
                                ? 'bg-emerald-900/60'
                                : 'bg-emerald-100/90 border-emerald-800/70'
                              : 'hover:bg-muted/30 dark:hover:bg-white/5'
                          )}
	                        >
	                          <Avatar
	                            userId={associate.id ?? null}
	                            src={associate.avatar}
	                            name={resolveDisplayName(associate)}
	                            size="md"
	                          />
                          <div className="flex-1 text-left min-w-0">
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-medium text-foreground truncate">
                                {resolveDisplayName(associate)}
                              </span>
                              {conversation?.lastMemoAt && (
                                <span className="text-xs text-muted-foreground">
                                  {formatDistanceToNow(new Date(conversation.lastMemoAt), {
                                    addSuffix: false,
                                  })}
                                </span>
                              )}
                            </div>
                            {conversation?.lastMemo ? (
                              <p className="text-sm text-muted-foreground truncate">
                                {conversation.lastMemo.content}
                              </p>
                            ) : (
                              <p className="text-sm text-muted-foreground truncate">
                                @{associate.username}
                              </p>
                            )}
                          </div>
                          {conversation?.unreadCount ? (
                            <span className="text-xs bg-primary text-white rounded-full px-2 py-0.5">
                              {conversation.unreadCount}
                            </span>
                          ) : null}
                        </button>
                      ))
                    )}
                  </div>
                )}

                {showOthers && (
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
                      Other Contacts
                    </p>
                    {isContactsLoading ? (
                      <p className="text-sm text-muted-foreground">Loading contacts...</p>
                    ) : filteredOtherContacts.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No other contacts found.</p>
                    ) : (
                      filteredOtherContacts.map((contact) => (
                        <div
                          key={contact.id}
                          className="w-full my-0.5 flex items-center gap-3 p-3 rounded-xl border bg-card border-transparent dark:bg-transparent dark:border-white/70"
                        >
                          <div className="w-10 h-10 rounded-full bg-emerald-900/60 flex items-center justify-center text-xs font-semibold text-emerald-50">
                            {contact.name
                              .split(' ')
                              .map((n) => n[0])
                              .join('')
                              .slice(0, 2)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">
                              {contact.name}
                            </p>
                            {contact.label && (
                              <p className="text-xs text-muted-foreground truncate">
                                {contact.label}
                              </p>
                            )}
                            {contact.email && (
                              <p className="text-xs text-muted-foreground truncate">
                                {contact.email}
                              </p>
                            )}
                            {contact.phone && (
                              <p className="text-xs text-muted-foreground truncate">
                                {contact.phone}
                              </p>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </>
            )}

            {activePanel === 'calls' && (
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
                  Recent Calls
                </p>
                {displayCallConversations.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No recent calls yet.</p>
                ) : (
                  displayCallConversations.map((conversation) => (
                    <button
                      key={conversation.id}
                      onClick={() => {
                        setSelectedConversationId(conversation.id);
                        setShowMobileChat(true);
                      }}
                      className={clsx(
                        'w-full my-0.5 flex items-center gap-3 p-3 rounded-xl transition-all border bg-card border-transparent dark:bg-transparent dark:border-white/70',
                        selectedConversation?.id === conversation.id
                          ? isDark
                            ? 'bg-emerald-900/60'
                            : 'bg-emerald-100/90 border-emerald-800/70'
                          : 'hover:bg-muted/30 dark:hover:bg-white/5'
                      )}
	                    >
	                      <Avatar
	                        userId={conversation.otherUser.id ?? null}
	                        src={conversation.otherUser.avatar}
	                        name={resolveDisplayName(conversation.otherUser)}
	                        size="md"
	                      />
                      <div className="flex-1 text-left min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-medium text-foreground truncate">
                            {resolveDisplayName(conversation.otherUser)}
                          </span>
                          {conversation.lastMemoAt && (
                            <span className="text-xs text-muted-foreground">
                              {formatDistanceToNow(new Date(conversation.lastMemoAt), {
                                addSuffix: false,
                              })}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground truncate">
                          {conversation.lastMemo?.content || 'Call log'}
                        </p>
                      </div>
                      {conversation.unreadCount ? (
                        <span className="text-xs bg-primary text-white rounded-full px-2 py-0.5">
                          {conversation.unreadCount}
                        </span>
                      ) : null}
                    </button>
                  ))
                )}
              </div>
            )}

            {activePanel === 'groups' && (
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
                  Recent Groups
                </p>
                {isGroupsLoading ? (
                  <p className="text-sm text-muted-foreground">Loading groups...</p>
                ) : displayGroups.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No groups yet.</p>
                ) : (
                  displayGroups.map((group) => (
                    <button
                      key={group.id}
                      onClick={() => {
                        setSelectedGroupId(group.id);
                        setShowMobileChat(true);
                      }}
                      className={clsx(
                        'w-full my-0.5 flex items-center gap-3 p-3 rounded-xl transition-all border bg-card border-transparent dark:bg-transparent dark:border-white/70',
                        selectedGroupId === group.id
                          ? isDark
                            ? 'bg-emerald-900/60'
                            : 'bg-emerald-100/90 border-emerald-800/70'
                          : 'hover:bg-muted/30 dark:hover:bg-white/5'
                      )}
                    >
                      <Avatar
                        src={group.avatar}
                        name={group.name}
                        size="md"
                      />
                      <div className="flex-1 text-left min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-medium text-foreground truncate">
                            {group.name}
                          </span>
                          {group.lastMemoAt && (
                            <span className="text-xs text-muted-foreground">
                              {formatDistanceToNow(new Date(group.lastMemoAt), {
                                addSuffix: false,
                              })}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground truncate">
                          {group.lastMemo?.content || `${group.memberCount} members`}
                        </p>
                      </div>
                      {group.unreadCount ? (
                        <span className="text-xs bg-primary text-white rounded-full px-2 py-0.5">
                          {group.unreadCount}
                        </span>
                      ) : null}
                    </button>
                  ))
                )}
              </div>
            )}

            {activePanel === 'status' && (
              <div className="text-sm text-muted-foreground">
                Create a new post without leaving your memos.
              </div>
            )}
          </div>
        </div>
        {incomingCall && !suppressIncomingCallCard && (
          <div className="fixed bottom-6 right-6 z-[60] w-[320px] rounded-2xl border border-emerald-500/40 bg-emerald-950/95 p-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-emerald-500/20 flex items-center justify-center animate-pulse">
                <Phone className="h-5 w-5 text-emerald-200" />
              </div>
              <div className="flex-1">
                <p className="text-xs uppercase tracking-[0.3em] text-emerald-300/70">
                  Incoming Call
                </p>
                <p className="text-sm text-emerald-50 font-semibold">
                  {incomingCaller
                    ? resolveDisplayName(incomingCaller)
                    : 'Unknown Caller'}
                </p>
                <p className="text-xs text-emerald-200/70">
                  {incomingCall.mode === 'video' ? 'Video call' : 'Voice call'}
                </p>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <Button type="button" className="flex-1" onClick={handleAcceptIncomingCall}>
                Accept
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="flex-1"
                onClick={handleRejectIncomingCall}
              >
                Reject
              </Button>
            </div>
            {!isAudioUnlocked && (
              <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-900/40 px-3 py-2 text-xs text-emerald-100">
                <div className="flex items-center justify-between gap-2">
                  <span>Tap to enable ring sound.</span>
                  <button
                    type="button"
                    className="rounded-full border border-emerald-400/60 px-3 py-1 text-[10px] uppercase tracking-[0.2em] text-emerald-50 hover:bg-emerald-700/60"
                    onClick={enableCallSounds}
                  >
                    Enable
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        <Dialog
          open={isContactDialogOpen}
          onOpenChange={(open) => {
            setIsContactDialogOpen(open);
            if (!open) resetContactForm();
          }}
        >
          <DialogContent className="bg-card">
            <DialogHeader>
              <DialogTitle>Add Contact</DialogTitle>
              <DialogDescription>
                Save non-Vote contacts so you can find them quickly.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Full name"
                value={contactForm.name}
                onChange={(e) => setContactForm((prev) => ({ ...prev, name: e.target.value }))}
                className="input-field"
              />
              <input
                type="email"
                placeholder="Email address"
                value={contactForm.email}
                onChange={(e) => setContactForm((prev) => ({ ...prev, email: e.target.value }))}
                className="input-field"
              />
              <input
                type="tel"
                placeholder="Phone number"
                value={contactForm.phone}
                onChange={(e) => setContactForm((prev) => ({ ...prev, phone: e.target.value }))}
                className="input-field"
              />
              <input
                type="text"
                placeholder="Label (optional)"
                value={contactForm.label}
                onChange={(e) => setContactForm((prev) => ({ ...prev, label: e.target.value }))}
                className="input-field"
              />
              {contactError && (
                <p className="text-sm text-destructive">{contactError}</p>
              )}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsContactDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="button" onClick={handleCreateContact} disabled={isContactSaving}>
                {isContactSaving ? 'Saving...' : 'Save Contact'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog
          open={isCallPickerOpen}
          onOpenChange={(open) => setIsCallPickerOpen(open)}
        >
          <DialogContent className="bg-card">
            <DialogHeader>
              <DialogTitle>Select an associate</DialogTitle>
              <DialogDescription>
                Choose who you want to call.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 max-h-[320px] overflow-y-auto scrollbar-hide">
              {sortedAssociates.length === 0 ? (
                <p className="text-sm text-muted-foreground">No associates available.</p>
              ) : (
                sortedAssociates.map(({ associate }) => (
                  <button
                    key={associate.id}
                    type="button"
                    onClick={() => handleStartCallForAssociate(associate)}
                    className="w-full flex items-center gap-3 rounded-xl border border-border p-3 hover:bg-muted"
	                  >
	                    <Avatar
	                      userId={associate.id ?? null}
	                      src={associate.avatar}
	                      name={resolveDisplayName(associate)}
	                      size="sm"
	                    />
                    <span className="text-sm font-medium text-foreground">
                      {resolveDisplayName(associate)}
                    </span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      @{associate.username}
                    </span>
                  </button>
                ))
              )}
            </div>
          </DialogContent>
        </Dialog>
        <Dialog open={isNetworkCallOpen} onOpenChange={(open) => setIsNetworkCallOpen(open)}>
          <DialogContent className="bg-card">
            <DialogHeader>
              <DialogTitle>Network Call</DialogTitle>
              <DialogDescription>
                Enter a Matrix ID to start a call.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="@user:server.com"
                value={networkMatrixId}
                onChange={(e) => setNetworkMatrixId(e.target.value)}
                className="input-field"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsNetworkCallOpen(false)}
              >
                Cancel
              </Button>
              <Button type="button" onClick={handleStartNetworkCall} disabled={isNetworkCallLoading}>
                {isNetworkCallLoading ? 'Calling...' : 'Start Call'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
































