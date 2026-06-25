import { Server as SocketServer, Socket } from 'socket.io';
import { Server as HTTPServer } from 'http';
import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import { cacheHelpers } from '../config/redis.js';
import prisma from '../config/database.js';
import { sendCallInvitePush } from './firebase.service.js';
import { JWTPayload, MemoResponse, NotificationResponse, VoteOptionResponse } from '../types/index.js';

class SocketService {
  private io: SocketServer | null = null;
  private userSockets: Map<string, Set<string>> = new Map();

  private getAllowedOrigins(): string[] {
    return process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(',').map((origin) => origin.trim())
      : [config.frontendUrl];
  }

  private isPrivateHost(hostname: string): boolean {
    if (['localhost', '127.0.0.1', '::1'].includes(hostname)) return true;
    if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
    const match = hostname.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
    if (match) {
      const second = Number(match[1]);
      if (second >= 16 && second <= 31) return true;
    }
    return false;
  }

  // Initialize socket server
  initialize(server: HTTPServer): void {
    const allowedOrigins = this.getAllowedOrigins();
    this.io = new SocketServer(server, {
      cors: {
        origin: (origin, callback) => {
          if (!origin) return callback(null, true);

          if (allowedOrigins.includes(origin)) {
            callback(null, true);
            return;
          }

          if (config.nodeEnv === 'development') {
            try {
              const { hostname } = new URL(origin);
              if (this.isPrivateHost(hostname)) {
                callback(null, true);
                return;
              }
            } catch {
              // fall through to deny
            }
          }

          callback(new Error('Not allowed by CORS'));
        },
        methods: ['GET', 'POST'],
        credentials: true,
      },
      pingTimeout: 60000,
      pingInterval: 25000,
    });

    // Authentication middleware
    this.io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
        
        if (!token) {
          return next(new Error('Authentication required'));
        }

        const decoded = jwt.verify(token, config.jwt.secret) as JWTPayload;
        if (decoded.tokenId) {
          const session = await prisma.refreshToken.findFirst({
            where: {
              id: decoded.tokenId,
              userId: decoded.userId,
              expiresAt: { gt: new Date() },
            },
            select: { id: true },
          });
          if (!session) {
            return next(new Error('Session revoked'));
          }
        }
        socket.data.user = decoded;
        next();
      } catch (error) {
        next(new Error('Invalid token'));
      }
    });

    this.io.on('connection', (socket) => this.handleConnection(socket));

    console.log('✅ Socket.IO initialized');
  }

  // Handle new connection
  private handleConnection(socket: Socket): void {
    const userId = socket.data.user.userId;
    console.log(`User connected: ${userId}`);

    // Track user socket
    if (!this.userSockets.has(userId)) {
      this.userSockets.set(userId, new Set());
    }
    this.userSockets.get(userId)!.add(socket.id);

    // Mark user as online
    cacheHelpers.setUserOnline(userId);

    // Join user's personal room
    socket.join(`user:${userId}`);

    // Emit online status to followers/associates
    this.emitUserOnline(userId);

    // Handle joining rooms
    socket.on('join:conversation', (conversationId: string) => {
      socket.join(`conversation:${conversationId}`);
    });

    socket.on('leave:conversation', (conversationId: string) => {
      socket.leave(`conversation:${conversationId}`);
    });

    socket.on('join:group', (groupId: string) => {
      socket.join(`group:${groupId}`);
    });

    socket.on('leave:group', (groupId: string) => {
      socket.leave(`group:${groupId}`);
    });

    socket.on('join:proposition', (propositionId: string) => {
      socket.join(`proposition:${propositionId}`);
    });

    socket.on('leave:proposition', (propositionId: string) => {
      socket.leave(`proposition:${propositionId}`);
    });

    // Handle typing indicators
    socket.on('typing:start', (data: { conversationId?: string; groupId?: string }) => {
      const room = data.conversationId
        ? `conversation:${data.conversationId}`
        : `group:${data.groupId}`;
      socket.to(room).emit('typing:start', { userId, ...data });
    });

    socket.on('typing:stop', (data: { conversationId?: string; groupId?: string }) => {
      const room = data.conversationId
        ? `conversation:${data.conversationId}`
        : `group:${data.groupId}`;
      socket.to(room).emit('typing:stop', { userId, ...data });
    });

    // Handle call invites
    socket.on(
      'call:invite',
      async (data: { toUserId: string; conversationId: string; mode: 'voice' | 'video' }) => {
        if (!data?.toUserId || !data?.conversationId) return;
        const payload = {
          conversationId: data.conversationId,
          fromUserId: userId,
          mode: data.mode,
          createdAt: new Date().toISOString(),
        };
        this.emitToUser(data.toUserId, 'call:invite', payload);

        // FCM push for when recipient's app is backgrounded or killed
        try {
          const [recipient, sender] = await Promise.all([
            prisma.user.findUnique({ where: { id: data.toUserId }, select: { fcmToken: true } }),
            prisma.user.findUnique({ where: { id: userId }, select: { displayName: true, username: true } }),
          ]);
          if (recipient?.fcmToken) {
            void sendCallInvitePush(recipient.fcmToken, {
              callerName:     sender?.displayName || sender?.username || userId,
              callerId:       userId,
              conversationId: data.conversationId,
              mode:           data.mode,
            });
          }
        } catch { /* non-fatal */ }
      }
    );

    socket.on(
      'call:accept',
      (data: { toUserId: string; conversationId: string }) => {
        if (!data?.toUserId || !data?.conversationId) return;
        this.emitToUser(data.toUserId, 'call:accept', {
          conversationId: data.conversationId,
          fromUserId: userId,
          createdAt: new Date().toISOString(),
        });
      }
    );

    socket.on(
      'call:reject',
      (data: { toUserId: string; conversationId: string }) => {
        if (!data?.toUserId || !data?.conversationId) return;
        this.emitToUser(data.toUserId, 'call:reject', {
          conversationId: data.conversationId,
          fromUserId: userId,
          createdAt: new Date().toISOString(),
        });
      }
    );

    socket.on(
      'call:end',
      async (data: { toUserId: string; conversationId: string }) => {
        if (!data?.toUserId || !data?.conversationId) return;
        this.emitToUser(data.toUserId, 'call:end', {
          conversationId: data.conversationId,
          fromUserId: userId,
          createdAt: new Date().toISOString(),
        });
        // FCM push so backgrounded/killed recipient stops ringing immediately
        try {
          const recipient = await prisma.user.findUnique({
            where: { id: data.toUserId }, select: { fcmToken: true },
          });
          if (recipient?.fcmToken) {
            void sendCallInvitePush(recipient.fcmToken, {
              event: 'call:end',
              callerName: '', callerId: userId,
              conversationId: data.conversationId, mode: 'end',
            });
          }
        } catch { /* non-fatal */ }
      }
    );

    // Handle disconnection
    socket.on('disconnect', () => {
      console.log(`User disconnected: ${userId}`);
      
      const userSocketSet = this.userSockets.get(userId);
      if (userSocketSet) {
        userSocketSet.delete(socket.id);
        if (userSocketSet.size === 0) {
          this.userSockets.delete(userId);
          cacheHelpers.setUserOffline(userId);
          this.emitUserOffline(userId);
        }
      }
    });
  }

  // Emit to specific user
  emitToUser(userId: string, event: string, data: any): void {
    if (this.io) {
      this.io.to(`user:${userId}`).emit(event, data);
    }
  }

  // Emit new memo
  emitNewMemo(
    memo: MemoResponse,
    conversationId?: string,
    groupId?: string,
    receiverId?: string
  ): void {
    if (!this.io) return;

    if (conversationId) {
      this.io.to(`conversation:${conversationId}`).emit('memo:new', memo);
      // Also emit to receiver's personal room
      if (receiverId) {
        this.io.to(`user:${receiverId}`).emit('memo:new', memo);
      }
    } else if (groupId) {
      this.io.to(`group:${groupId}`).emit('memo:new', memo);
    }
  }

  // Emit memo read receipt
  emitMemoRead(memoId: string, userId: string): void {
    if (this.io) {
      this.io.emit('memo:read', { memoId, readBy: userId });
    }
  }

  // Emit vote update
  emitVote(propositionId: string, optionId: string, newCounts: VoteOptionResponse[]): void {
    if (this.io) {
      this.io.to(`proposition:${propositionId}`).emit('vote:new', {
        propositionId,
        optionId,
        newCounts,
      });
    }
  }

  // Emit yay
  emitYay(contentType: string, contentId: string, userId: string, newCount: number): void {
    if (this.io) {
      this.io.emit('yay:new', { contentType, contentId, userId, newCount });
    }
  }

  // Emit nay
  emitNay(contentType: string, contentId: string, userId: string, newCount: number): void {
    if (this.io) {
      this.io.emit('nay:new', { contentType, contentId, userId, newCount });
    }
  }

  // Emit primer converted
  emitPrimerConverted(primerId: string, propositionId: string): void {
    if (this.io) {
      this.io.emit('primer:converted', { primerId, propositionId });
    }
  }

  // Emit notification
  emitNotification(userId: string, notification: NotificationResponse): void {
    this.emitToUser(userId, 'notification:new', notification);
  }

  emitSessionRevoked(
    userId: string,
    data: { reason: string; message?: string; revokedAt?: string }
  ): void {
    this.emitToUser(userId, 'auth:session-revoked', {
      revokedAt: data.revokedAt ?? new Date().toISOString(),
      reason: data.reason,
      message: data.message,
    });
  }

  // Emit user online
  private emitUserOnline(userId: string): void {
    if (this.io) {
      this.io.emit('user:online', userId);
    }
  }

  // Emit user offline
  private emitUserOffline(userId: string): void {
    if (this.io) {
      this.io.emit('user:offline', userId);
    }
  }

  // Get online users
  getOnlineUsers(): string[] {
    return Array.from(this.userSockets.keys());
  }

  // Check if user is online
  isUserOnline(userId: string): boolean {
    return this.userSockets.has(userId) && this.userSockets.get(userId)!.size > 0;
  }
}

export const socketService = new SocketService();
