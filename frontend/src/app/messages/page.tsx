'use client';

import { useEffect, useState, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { clsx } from 'clsx';
import {
  MessageCircle,
  Send,
  Search,
  MoreVertical,
  Phone,
  Video,
  ArrowLeft,
  ImageIcon,
  Smile,
  Check,
  CheckCheck,
} from 'lucide-react';
import { formatDistanceToNow, format, isToday, isYesterday } from 'date-fns';

import { Card, Button, Avatar, Input } from '@/components/ui';
import { messaging, users, type Conversation, type Message, type User } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

export default function MessagesPage() {
  const searchParams = useSearchParams();
  const { user: currentUser, isAuthenticated } = useAuthStore();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isMessagesLoading, setIsMessagesLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showMobileChat, setShowMobileChat] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load conversations
  useEffect(() => {
    const loadConversations = async () => {
      if (!isAuthenticated) return;

      try {
        setIsLoading(true);
        const response = await messaging.getConversations();
        setConversations(response.data);

        // Check if we need to start a new conversation
        const userId = searchParams.get('user');
        if (userId) {
          // Start or find conversation with this user
          const existingConvo = response.data.find(
            (c: Conversation) => c.otherUser.id === userId
          );
          if (existingConvo) {
            setSelectedConversation(existingConvo);
            setShowMobileChat(true);
          } else {
            // Start new conversation
            const newConvo = await messaging.startConversation(userId);
            const userResponse = await users.getById(userId);
            const newConversation: Conversation = {
              id: newConvo.data.conversationId,
              otherUser: userResponse.data as User,
              unreadCount: 0,
              updatedAt: new Date().toISOString(),
            };
            setConversations([newConversation, ...response.data]);
            setSelectedConversation(newConversation);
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
  }, [isAuthenticated, searchParams]);

  // Load messages when conversation is selected
  useEffect(() => {
    const loadMessages = async () => {
      if (!selectedConversation) return;

      try {
        setIsMessagesLoading(true);
        const response = await messaging.getMessages(selectedConversation.id);
        setMessages(response.data.reverse()); // Reverse to show oldest first
      } catch (error) {
        console.error('Failed to load messages:', error);
      } finally {
        setIsMessagesLoading(false);
      }
    };

    loadMessages();
  }, [selectedConversation]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSelectConversation = (conversation: Conversation) => {
    setSelectedConversation(conversation);
    setShowMobileChat(true);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConversation || !newMessage.trim() || isSending) return;

    const messageContent = newMessage.trim();
    setNewMessage('');
    setIsSending(true);

    // Optimistic update
    const tempMessage: Message = {
      id: `temp-${Date.now()}`,
      sender: currentUser!,
      content: messageContent,
      mediaUrls: [],
      messageType: 'TEXT',
      isRead: false,
      isDeleted: false,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempMessage]);

    try {
      const response = await messaging.sendMessage(selectedConversation.id, messageContent);
      // Replace temp message with real one
      setMessages((prev) =>
        prev.map((m) => (m.id === tempMessage.id ? response.data : m))
      );
    } catch (error) {
      console.error('Failed to send message:', error);
      // Remove temp message on error
      setMessages((prev) => prev.filter((m) => m.id !== tempMessage.id));
      setNewMessage(messageContent); // Restore message
    } finally {
      setIsSending(false);
      inputRef.current?.focus();
    }
  };

  const formatMessageTime = (date: string) => {
    const d = new Date(date);
    if (isToday(d)) return format(d, 'h:mm a');
    if (isYesterday(d)) return `Yesterday ${format(d, 'h:mm a')}`;
    return format(d, 'MMM d, h:mm a');
  };

  const filteredConversations = conversations.filter((c) =>
    c.otherUser.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.otherUser.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (!isAuthenticated) {
    return (
      <div className="h-full overflow-y-auto">
        <Card className="text-center py-12">
          <MessageCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground mb-4">Sign in to view your messages</p>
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
                Messages
              </h1>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search conversations..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input-field pl-10 py-2"
                />
              </div>
            </div>

            {/* Conversations */}
            <div className="flex-1 overflow-y-auto">
              {isLoading ? (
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
              ) : filteredConversations.length === 0 ? (
                <div className="p-8 text-center">
                  <MessageCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">No conversations yet</p>
                </div>
              ) : (
                filteredConversations.map((conversation) => (
                  <button
                    key={conversation.id}
                    onClick={() => handleSelectConversation(conversation)}
                    className={clsx(
                      'w-full flex items-center gap-3 p-4 hover:bg-muted transition-all text-left',
                      selectedConversation?.id === conversation.id && 'bg-muted'
                    )}
                  >
                    <div className="relative">
                      <Avatar
                        src={conversation.otherUser.avatar}
                        name={conversation.otherUser.displayName}
                        size="lg"
                      />
                      {conversation.unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 w-5 h-5 bg-primary rounded-full flex items-center justify-center text-xs font-bold text-white">
                          {conversation.unreadCount}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium text-foreground truncate">
                          {conversation.otherUser.displayName}
                        </span>
                        {conversation.lastMessage && (
                          <span className="text-xs text-muted-foreground">
                            {formatDistanceToNow(new Date(conversation.updatedAt), {
                              addSuffix: false,
                            })}
                          </span>
                        )}
                      </div>
                      {conversation.lastMessage && (
                        <p className="text-sm text-muted-foreground truncate">
                          {conversation.lastMessage.content}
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
                      name={selectedConversation.otherUser.displayName}
                      size="md"
                    />
                    <div>
                      <h2 className="font-semibold text-foreground">
                        {selectedConversation.otherUser.displayName}
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        @{selectedConversation.otherUser.username}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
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

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {isMessagesLoading ? (
                    <div className="flex items-center justify-center h-full">
                      <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                      <Avatar
                        src={selectedConversation.otherUser.avatar}
                        name={selectedConversation.otherUser.displayName}
                        size="xl"
                        className="mb-4"
                      />
                      <h3 className="font-semibold text-foreground mb-1">
                        {selectedConversation.otherUser.displayName}
                      </h3>
                      <p className="text-muted-foreground text-sm">
                        Start your conversation with{' '}
                        {selectedConversation.otherUser.displayName}
                      </p>
                    </div>
                  ) : (
                    <>
                      {messages.map((message, index) => {
                        const isOwn = message.sender.id === currentUser?.id;
                        const showAvatar =
                          !isOwn &&
                          (index === 0 ||
                            messages[index - 1].sender.id !== message.sender.id);

                        return (
                          <div
                            key={message.id}
                            className={clsx(
                              'flex items-end gap-2',
                              isOwn && 'flex-row-reverse'
                            )}
                          >
                            {showAvatar ? (
                              <Avatar
                                src={message.sender.avatar}
                                name={message.sender.displayName}
                                size="sm"
                              />
                            ) : (
                              !isOwn && <div className="w-8" />
                            )}
                            <div
                              className={clsx(
                                'max-w-[70%] px-4 py-2 rounded-2xl',
                                isOwn
                                  ? 'bg-primary text-white rounded-br-md'
                                  : 'bg-muted text-foreground rounded-bl-md'
                              )}
                            >
                              <p>{message.content}</p>
                              <div
                                className={clsx(
                                  'flex items-center gap-1 mt-1 text-xs',
                                  isOwn ? 'text-primary-foreground' : 'text-muted-foreground'
                                )}
                              >
                                <span>{formatMessageTime(message.createdAt)}</span>
                                {isOwn && (
                                  message.isRead ? (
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
                      <div ref={messagesEndRef} />
                    </>
                  )}
                </div>

                {/* Message Input */}
                <form
                  onSubmit={handleSendMessage}
                  className="p-4 border-t border-border"
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
                    >
                      <ImageIcon className="w-5 h-5" />
                    </button>
                    <input
                      ref={inputRef}
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder="Type a message..."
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
                      disabled={!newMessage.trim() || isSending}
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
                  Your Messages
                </h2>
                <p className="text-muted-foreground max-w-sm">
                  Select a conversation to start messaging or find someone new to chat with.
                </p>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
