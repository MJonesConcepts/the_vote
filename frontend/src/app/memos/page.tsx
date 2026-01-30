'use client';

import { useEffect, useMemo, useState, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { clsx } from 'clsx';
import { io, type Socket } from 'socket.io-client';
import {
  MessageCircle,
  Send,
  Search,
  MoreVertical,
  Phone,
  Video,
  ArrowLeft,
  ImageIcon,
  Camera,
  Mic,
  UserPlus,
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
  getToken,
  memos as memoApi,
  videos,
  users,
  type Conversation,
  type Memo,
  type MemoType,
  type MemoContact,
  type Video,
  type User,
} from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { showToast } from '@/lib/toast';

type Attachment = {
  id: string;
  file: File;
  kind: 'image' | 'video' | 'audio' | 'camera' | 'file';
};

export default function MemosPage() {
  const searchParams = useSearchParams();
  const { user: currentUser, isAuthenticated } = useAuthStore();
  const userParam = searchParams.get('user') || '';

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('lastMemoConversationId');
  });
  const [memos, setMemos] = useState<Memo[]>([]);
  const [repostVideos, setRepostVideos] = useState<Record<string, Video>>({});
  const [newMemo, setNewMemo] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);

  const [isMemosLoading, setIsMemosLoading] = useState(false);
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
  const [isDragActive, setIsDragActive] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [sharePreview, setSharePreview] = useState<string | null>(null);
  const [shareFileName, setShareFileName] = useState<string | null>(null);
  const [contactFilter, setContactFilter] = useState<'all' | 'associates' | 'others'>('all');
  const resolveDisplayName = (u?: User | null) =>
    u?.role === 'SUPERUSER' ? "Clerk's Office" : u?.displayName || 'User';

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

  const selectedConversation = useMemo(
    () =>
      selectedConversationId
        ? conversations.find((c) => c.id === selectedConversationId) ?? null
        : null,
    [conversations, selectedConversationId]
  );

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

  // Socket connection
  useEffect(() => {
    if (!isAuthenticated) return;
    const token = getToken();
    if (!token) return;

    const socketUrl = API_URL.replace(/\/api\/v1\/?$/, '');
    const socket = io(socketUrl, { auth: { token } });
    socketRef.current = socket;

    socket.on('memo:new', (memo: Memo) => {
      const conversationId = memo.conversationId ?? null;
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
    });

    socket.on('memo:read', (data: { memoId: string; readBy: string }) => {
      if (data.readBy === currentUser?.id) return;
      setMemos((prev) =>
        prev.map((memo) =>
          memo.id === data.memoId ? { ...memo, isRead: true } : memo
        )
      );
    });

    socket.on('typing:start', (data: { conversationId?: string; userId: string }) => {
      if (
        data.conversationId &&
        data.conversationId === selectedConversationIdRef.current &&
        data.userId !== currentUser?.id
      ) {
        setIsOtherTyping(true);
      }
    });

    socket.on('typing:stop', (data: { conversationId?: string; userId: string }) => {
      if (
        data.conversationId &&
        data.conversationId === selectedConversationIdRef.current &&
        data.userId !== currentUser?.id
      ) {
        setIsOtherTyping(false);
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isAuthenticated, currentUser?.id]);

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

  // Load memos when conversation is selected
  useEffect(() => {
    const loadMemos = async () => {
      if (!selectedConversation) return;

      try {
        setIsMemosLoading(true);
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
      } finally {
        setIsMemosLoading(false);
      }
    };

    loadMemos();
  }, [selectedConversation]);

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
    const loadReposts = async () => {
      const urls = memos
        .map((memo) => parseRepostUrl(memo.content))
        .filter(Boolean) as string[];
      if (urls.length === 0) return;

      const next: Record<string, Video> = { ...repostVideos };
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
      const updated: Record<string, Video> = { ...next };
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

  const handleSelectAssociate = async (associate: User) => {
    const existing = conversations.find((c) => c.otherUser.id === associate.id);
    if (existing) {
      setSelectedConversationId(existing.id);
      setShowMobileChat(true);
      return;
    }
    try {
      const response = await memoApi.startConversation(associate.id);
      const newConversation: Conversation = {
        id: response.data.conversationId,
        otherUser: associate,
        unreadCount: 0,
        lastMemoAt: new Date().toISOString(),
      };
      setConversations((prev) => [newConversation, ...prev]);
      setSelectedConversationId(newConversation.id);
      setShowMobileChat(true);
    } catch (error) {
      console.error('Failed to start conversation:', error);
      showToast('Unable to start a new memo thread yet.');
    }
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
    if (!selectedConversation || isSending) return;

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
      setMemos((prev) => [...prev, tempMemo]);

      const response = await memoApi.sendMemo(selectedConversation.id, {
        content: memoContent || undefined,
        mediaUrls,
        mediaTypes,
        memoType,
      });
      // Replace temp memo with real one
      setMemos((prev) =>
        prev.map((m) => (m.id === tempMemo.id ? response.data : m))
      );
    } catch (error) {
      console.error('Failed to send memo:', error);
      // Remove temp memo on error
      setMemos((prev) => prev.filter((m) => !m.id.startsWith('temp-')));
      setNewMemo(memoContent); // Restore memo
      setAttachments(pendingAttachments);
    } finally {
      setIsSending(false);
      const socket = socketRef.current;
      if (socket && selectedConversation?.id) {
        socket.emit('typing:stop', { conversationId: selectedConversation.id });
      }
      inputRef.current?.focus();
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
  const memoSearchTerm = memoSearchQuery.trim().toLowerCase();
  const visibleMemos = memoSearchTerm
    ? memos.filter((memo) =>
        (memo.content || '').toLowerCase().includes(memoSearchTerm)
      )
    : memos;

  if (!isAuthenticated) {
    return (
      <div className="h-full overflow-y-auto">
        <Card className="text-center py-12">
          <MessageCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground mb-4">Sign in to view your memos</p>
          <Button onClick={() => window.location.href = '/auth/login'}>Sign In</Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="h-full min-h-0">
      <div className="flex h-full min-h-0 w-full">
        <div className="flex-1 flex min-h-0 w-full">
                    {/* Icon Rail */}
          <div className="hidden md:flex w-[56px] flex-col items-center gap-3 py-4 border-r border-border bg-muted/30">
            <Avatar src={currentUser?.avatar} name={resolveDisplayName(currentUser)} size="sm" />
            <div className="w-8 h-px bg-border" />
            <button className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted">
              <img
                src="/nav/messaging_i.png"
                alt="Memos"
                className="w-5 h-5 block dark:hidden"
              />
              <img
                src="/nav/messaging_iw.png"
                alt="Memos"
                className="w-5 h-5 hidden dark:block"
              />
            </button>
            <button className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted">
              <Phone className="w-5 h-5" />
            </button>
            <button className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted">
              <Video className="w-5 h-5" />
            </button>
            <button className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted">
              <Search className="w-5 h-5" />
            </button>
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
              <h2 className="text-sm font-semibold text-foreground">Contacts</h2>
              <button
                className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
                onClick={() => setIsContactDialogOpen(true)}
              >
                <UserPlus className="w-5 h-5" />
              </button>
            </div>
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search contacts"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input-field pl-10 py-2"
              />
            </div>
            <div className="flex gap-2">
              {(['all', 'associates', 'others'] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setContactFilter(filter)}
                  className={clsx(
                    'px-3 py-1 rounded-full text-xs font-medium transition',
                    contactFilter === filter
                      ? 'bg-primary/20 text-primary'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                  )}
                >
                  {filter === 'all' ? 'All' : filter === 'associates' ? 'Associates' : 'Other'}
                </button>
              ))}
            </div>
          </div>

          {/* Associates */}
          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {showAssociates && (
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
                  The Vote Associates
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
                        'w-full flex items-center gap-3 p-3 rounded-xl transition-all border bg-card border-transparent dark:bg-transparent dark:border-white/70',
                        selectedConversation?.id === conversation?.id
                          ? 'bg-emerald-900/60'
                          : 'hover:bg-muted/30 dark:hover:bg-white/5'
                      )}
                    >
                      <Avatar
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
                      className="w-full flex items-center gap-3 p-3 rounded-xl border bg-card border-transparent dark:bg-transparent dark:border-white/70"
                    >
                      <div className="w-10 h-10 rounded-full bg-emerald-900/60 flex items-center justify-center text-xs font-semibold text-emerald-50">
                        {contact.name
                          .split(' ')
                          .map((n) => n[0])
                          .join('')
                          .slice(0, 2)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{contact.name}</p>
                        {contact.label && (
                          <p className="text-xs text-muted-foreground truncate">{contact.label}</p>
                        )}
                        {contact.email && (
                          <p className="text-xs text-muted-foreground truncate">{contact.email}</p>
                        )}
                        {contact.phone && (
                          <p className="text-xs text-muted-foreground truncate">{contact.phone}</p>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

          {/* Chat Area */}
          <div
            className={clsx(
              'flex-[1.5] flex flex-col order-2 max-w-none w-full min-w-0',
              !showMobileChat && 'hidden md:flex'
            )}
          >
            {selectedConversation ? (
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
                        className="input-field pl-9 py-1.5 text-sm w-48"
                      />
                    </div>
                    <button className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg">
                      <Phone className="w-5 h-5" />
                    </button>
                    <button className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg">
                      <Video className="w-5 h-5" />
                    </button>
                    <button className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg">
                      <MoreVertical className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Memos */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {isMemosLoading ? (
                    <div className="flex items-center justify-center h-full">
                      <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
                    </div>
                  ) : memos.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                      <Avatar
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
                                      video.thumbnailUrl || '/thumbnails/prop_thumb_2.png';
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
                    <button
                      type="button"
                      className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
                    >
                      <Smile className="w-5 h-5" />
                    </button>
                    <Button
                      type="submit"
                      disabled={(!newMemo.trim() && attachments.length === 0) || isSending}
                      size="sm"
                    >
                      <Send className="w-4 h-4" />
                    </Button>
                  </div>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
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
          </div>
        </div>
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
      </div>
    </div>
  );
}
































