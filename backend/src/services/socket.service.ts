import { Server as SocketServer, Socket } from 'socket.io';
import { Server as HTTPServer } from 'http';
import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import { cacheHelpers } from '../config/redis.js';
import { JWTPayload, MessageResponse, NotificationResponse, VoteOptionResponse } from '../types/index.js';

class SocketService {
  private io: SocketServer | null = null;
  private userSockets: Map<string, Set<string>> = new Map();

  // Initialize socket server
  initialize(server: HTTPServer): void {
    this.io = new SocketServer(server, {
      cors: {
        origin: config.frontendUrl,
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

  // Emit new message
  emitNewMessage(
    message: MessageResponse,
    conversationId?: string,
    groupId?: string,
    receiverId?: string
  ): void {
    if (!this.io) return;

    if (conversationId) {
      this.io.to(`conversation:${conversationId}`).emit('message:new', message);
      // Also emit to receiver's personal room
      if (receiverId) {
        this.io.to(`user:${receiverId}`).emit('message:new', message);
      }
    } else if (groupId) {
      this.io.to(`group:${groupId}`).emit('message:new', message);
    }
  }

  // Emit message read receipt
  emitMessageRead(messageId: string, userId: string): void {
    if (this.io) {
      this.io.emit('message:read', { messageId, readBy: userId });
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
