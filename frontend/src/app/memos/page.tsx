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
  Smile,
  Check,
  CheckCheck,
} from 'lucide-react';
import { formatDistanceToNow, format, isToday, isYesterday } from 'date-fns';

import { Card, Button, Avatar } from '@/components/ui';
import ImageGroup from '@/components/media/ImageGroup';
import {
  API_URL,
  getToken,
  memos as memoApi,
  videos,
  search,
  users,
  type Conversation,
  type Memo,
  type MemoType,
  type Video,
  type User,
} from '@/lib/api';
import { useAuthStore } from '@/store/auth';

type Attachment = {
  id: string;
  file: File;
  kind: 'image' | 'video' | 'audio' | 'camera';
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
  const [isLoading, setIsLoading] = useState(true);
  const [isMemosLoading, setIsMemosLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [associates, setAssociates] = useState<User[]>([]);
  const [isAssociatesLoading, setIsAssociatesLoading] = useState(false);
  const [memoSearchQuery, setMemoSearchQuery] = useState('');
  const [isOtherTyping, setIsOtherTyping] = useState(false);
  const [showMobileChat, setShowMobileChat] = useState(false);

  const resolveDisplayName = (u?: User | null) =>
    u?.role === 'SUPERUSER' ? "Clerk's Office" : u?.displayName || 'User';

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
  const socketRef = useRef<Socket | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const selectedConversationIdRef = useRef<string | null>(null);

  // Load conversations
  useEffect(() => {
    const loadConversations = async () => {
      if (!isAuthenticated) return;

      try {
        setIsLoading(true);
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
        setIsLoading(false);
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

  // Load search results
  useEffect(() => {
    if (!isAuthenticated) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }

    const handle = setTimeout(async () => {
      try {
        setIsSearching(true);
        const response = await search.query(trimmed, 'users');
        const usersFound = response.data.users.filter((u) => u.id !== currentUser?.id);
        setSearchResults(usersFound);
      } catch (error) {
        console.error('Failed to search associates:', error);
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(handle);
  }, [searchQuery, isAuthenticated, currentUser?.id]);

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


  const handleSelectConversation = (conversation: Conversation) => {
    setSelectedConversationId(conversation.id);
    setShowMobileChat(true);
    setConversations((prev) =>
      prev.map((c) => (c.id === conversation.id ? { ...c, unreadCount: 0 } : c))
    );
    if (typeof window !== 'undefined') {
      localStorage.setItem('lastMemoConversationId', conversation.id);
    }
  };

  const handleSelectAssociate = async (user: User) => {
    const existingConvo = conversations.find((c) => c.otherUser.id === user.id);
    if (existingConvo) {
      setSelectedConversationId(existingConvo.id);
      setShowMobileChat(true);
      setConversations((prev) =>
        prev.map((c) => (c.id === existingConvo.id ? { ...c, unreadCount: 0 } : c))
      );
      if (typeof window !== 'undefined') {
        localStorage.setItem('lastMemoConversationId', existingConvo.id);
      }
      return;
    }

    try {
      const newConvo = await memoApi.startConversation(user.id);
      const newConversation: Conversation = {
        id: newConvo.data.conversationId,
        otherUser: user,
        unreadCount: 0,
        lastMemoAt: new Date().toISOString(),
      };
      setConversations((prev) => [newConversation, ...prev]);
      setSelectedConversationId(newConversation.id);
      setShowMobileChat(true);
      if (typeof window !== 'undefined') {
        localStorage.setItem('lastMemoConversationId', newConversation.id);
      }
    } catch (error) {
      console.error('Failed to start memo thread:', error);
    }
  };

  const addAttachment = (files: FileList | null, kind: Attachment['kind']) => {
    if (!files || files.length === 0) return;
    const next = Array.from(files).map((file) => ({
      id: `${kind}-${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      kind,
    }));
    setAttachments((prev) => [...prev, ...next]);
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const deriveMemoType = (items: Attachment[], content: string): MemoType => {
    if (content) return 'TEXT';
    const kinds = new Set(
      items.map((item) => (item.kind === 'camera' ? 'image' : item.kind))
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
    const marker = content.match(/::repost::(https?:\/\/[^\s]+)\s*/i);
    if (marker?.[1]) return marker[1];
    const direct = content.match(/https?:\/\/[^\s]+\/the-floor\/watch\/[^\s]+/i);
    return direct?.[0] ?? null;
  };

  const stripRepostMarker = (content?: string | null) => {
    if (!content) return '';
    return content.replace(/::repost::(https?:\/\/[^\s]+)\s*/i, '').trim();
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
    <div className="h-full overflow-y-auto">
      <div className="h-[calc(100vh-8rem)] max-w-5xl mx-auto">
        <Card padding="none" className="h-full flex overflow-hidden">
          {/* Conversations List */}
          <div
            className={clsx(
              'w-full md:w-80 lg:w-96 border-r border-border flex flex-col',
              showMobileChat && 'hidden md:flex'
            )}
          >
            {/* Header */}
            <div className="p-4 border-b border-border">
              <h1 className="text-xl font-display font-bold text-foreground mb-4">
                Memos
              </h1>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search associates..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input-field pl-10 py-2"
                />
              </div>
            </div>

            {/* Associates */}
            <div className="flex-1 overflow-y-auto">
              {isLoading || isAssociatesLoading || isSearching ? (
                <div className="p-4 space-y-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center gap-3 animate-pulse">
                      <div className="w-12 h-12 rounded-full bg-muted" />
                      <div className="flex-1">
                        <div className="h-4 w-24 bg-muted rounded mb-1" />
                        <div className="h-3 w-32 bg-muted rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : searchQuery.trim() ? (
                searchResults.length === 0 ? (
                  <div className="p-8 text-center">
                    <MessageCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">No associates found</p>
                  </div>
                ) : (
                  searchResults.map((user) => (
                    <button
                      key={user.id}
                      onClick={() => handleSelectAssociate(user)}
                      className="w-full flex items-center gap-3 p-4 hover:bg-muted transition-all text-left"
                    >
                      <Avatar
                        src={user.avatar}
                        name={resolveDisplayName(user)}
                        size="lg"
                      />
                      <div className="flex-1 min-w-0">
                        <span className="font-medium text-foreground truncate block">
                          {resolveDisplayName(user)}
                        </span>
                        <span className="text-sm text-muted-foreground truncate">
                          @{user.username}
                        </span>
                      </div>
                    </button>
                  ))
                )
              ) : sortedAssociates.length === 0 ? (
                <div className="p-8 text-center">
                  <MessageCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">No associates yet</p>
                </div>
              ) : (
                sortedAssociates.map(({ associate, conversation }) => (
                  <button
                    key={associate.id}
                    onClick={() => {
                      if (conversation) {
                        handleSelectConversation(conversation);
                      } else {
                        handleSelectAssociate(associate);
                      }
                    }}
                    className={clsx(
                      'w-full flex items-center gap-3 p-4 hover:bg-muted transition-all text-left',
                      conversation && selectedConversation?.id === conversation.id && 'bg-muted'
                    )}
                  >
                    <div className="relative">
                      <Avatar
                        src={associate.avatar}
                        name={resolveDisplayName(associate)}
                        size="lg"
                      />
                      {conversation && conversation.unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 w-5 h-5 bg-primary rounded-full flex items-center justify-center text-xs font-bold text-white">
                          {conversation.unreadCount}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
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
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Chat Area */}
          <div
            className={clsx(
              'flex-1 flex flex-col',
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
                  <MessageCircle className="w-10 h-10 text-muted-foreground" />
                </div>
                <h2 className="text-xl font-semibold text-foreground mb-2">
                  Your Memos
                </h2>
                <p className="text-muted-foreground max-w-sm">
                  Select a conversation to start a memo thread or find someone new to chat with.
                </p>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
