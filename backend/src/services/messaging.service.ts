import prisma from '../config/database.js';
import { SendMessageRequest, CreateGroupRequest, MessageResponse, ConversationResponse } from '../types/index.js';
import { 
  sanitizeUser, 
  AppError, 
  parsePagination, 
  createPaginationMeta,
  generateInviteCode 
} from '../utils/helpers.js';
import { socketService } from './socket.service.js';

export class MessagingService {
  // ============================================
  // DIRECT MESSAGES
  // ============================================

  // Get or create conversation
  async getOrCreateConversation(userId: string, otherUserId: string): Promise<string> {
    if (userId === otherUserId) {
      throw new AppError('Cannot message yourself', 400);
    }

    // Check if blocked
    const isBlocked = await prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: userId, blockedId: otherUserId },
          { blockerId: otherUserId, blockedId: userId },
        ],
      },
    });

    if (isBlocked) {
      throw new AppError('Cannot message this user', 400);
    }

    // Check for existing conversation
    let conversation = await prisma.conversation.findFirst({
      where: {
        OR: [
          { initiatorId: userId, receiverId: otherUserId },
          { initiatorId: otherUserId, receiverId: userId },
        ],
      },
    });

    if (!conversation) {
      conversation = await prisma.conversation.create({
        data: {
          initiatorId: userId,
          receiverId: otherUserId,
        },
      });
    }

    return conversation.id;
  }

  // Get user conversations
  async getConversations(userId: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [conversations, total] = await Promise.all([
      prisma.conversation.findMany({
        where: {
          OR: [
            { initiatorId: userId },
            { receiverId: userId },
          ],
        },
        include: {
          initiator: true,
          receiver: true,
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        skip,
        take,
        orderBy: { lastMessageAt: 'desc' },
      }),
      prisma.conversation.count({
        where: {
          OR: [
            { initiatorId: userId },
            { receiverId: userId },
          ],
        },
      }),
    ]);

    const formattedConversations: ConversationResponse[] = await Promise.all(
      conversations.map(async (conv) => {
        const otherUser = conv.initiatorId === userId ? conv.receiver : conv.initiator;
        const lastMessage = conv.messages[0];

        // Count unread messages
        const unreadCount = await prisma.message.count({
          where: {
            conversationId: conv.id,
            senderId: { not: userId },
            NOT: { readBy: { has: userId } },
          },
        });

        return {
          id: conv.id,
          otherUser: sanitizeUser(otherUser),
          lastMessage: lastMessage ? await this.formatMessage(lastMessage, userId) : null,
          unreadCount,
          lastMessageAt: conv.lastMessageAt,
        };
      })
    );

    return {
      data: formattedConversations,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // Get conversation messages
  async getConversationMessages(conversationId: string, userId: string, page?: number, limit?: number) {
    // Verify user is part of conversation
    const conversation = await prisma.conversation.findFirst({
      where: {
        id: conversationId,
        OR: [
          { initiatorId: userId },
          { receiverId: userId },
        ],
      },
    });

    if (!conversation) {
      throw new AppError('Conversation not found', 404);
    }

    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [messages, total] = await Promise.all([
      prisma.message.findMany({
        where: { conversationId },
        include: { sender: true },
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.message.count({ where: { conversationId } }),
    ]);

    // Mark messages as read
    await prisma.message.updateMany({
      where: {
        conversationId,
        senderId: { not: userId },
        NOT: { readBy: { has: userId } },
      },
      data: {
        readBy: { push: userId },
      },
    });

    return {
      data: await Promise.all(messages.map((m) => this.formatMessage(m, userId))),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // Send direct message
  async sendDirectMessage(
    conversationId: string,
    senderId: string,
    data: SendMessageRequest
  ): Promise<MessageResponse> {
    const conversation = await prisma.conversation.findFirst({
      where: {
        id: conversationId,
        OR: [
          { initiatorId: senderId },
          { receiverId: senderId },
        ],
      },
    });

    if (!conversation) {
      throw new AppError('Conversation not found', 404);
    }

    const message = await prisma.message.create({
      data: {
        senderId,
        conversationId,
        content: data.content,
        mediaUrls: data.mediaUrls || [],
        mediaTypes: data.mediaTypes || [],
        messageType: data.messageType || 'TEXT',
        replyToId: data.replyToId,
        deliveredTo: [senderId],
      },
      include: { sender: true },
    });

    // Update conversation last message time
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date() },
    });

    // Get receiver ID
    const receiverId = conversation.initiatorId === senderId
      ? conversation.receiverId
      : conversation.initiatorId;

    // Create notification
    await prisma.notification.create({
      data: {
        receiverId,
        senderId,
        type: 'MESSAGE',
        title: 'New Message',
        body: data.content?.substring(0, 100) || 'Sent media',
        data: { conversationId, messageId: message.id },
      },
    });

    // Emit socket event
    const formattedMessage = await this.formatMessage(message, senderId);
    try {
      socketService.emitNewMessage(formattedMessage, conversationId, undefined, receiverId);
    } catch (error) {
      console.error('Socket emit error:', error);
    }

    return formattedMessage;
  }

  // ============================================
  // GROUP MESSAGES
  // ============================================

  // Create group
  async createGroup(userId: string, data: CreateGroupRequest): Promise<any> {
    const group = await prisma.group.create({
      data: {
        name: data.name,
        description: data.description,
        avatar: data.avatar,
        creatorId: userId,
        isPublic: data.isPublic || false,
        inviteCode: generateInviteCode(),
        members: {
          create: [
            { userId, role: 'ADMIN' },
            ...(data.memberIds || []).map((id) => ({ userId: id, role: 'MEMBER' as const })),
          ],
        },
      },
      include: {
        members: {
          include: { user: true },
        },
      },
    });

    // Notify added members
    if (data.memberIds) {
      for (const memberId of data.memberIds) {
        await prisma.notification.create({
          data: {
            receiverId: memberId,
            senderId: userId,
            type: 'GROUP_INVITE',
            title: 'Added to Group',
            body: `You were added to "${group.name}"`,
            data: { groupId: group.id },
          },
        });
      }
    }

    return {
      id: group.id,
      name: group.name,
      description: group.description,
      avatar: group.avatar,
      isPublic: group.isPublic,
      inviteCode: group.inviteCode,
      memberCount: group.members.length,
      members: group.members.map((m) => ({
        user: sanitizeUser(m.user),
        role: m.role,
        joinedAt: m.joinedAt,
      })),
      createdAt: group.createdAt,
    };
  }

  // Get user groups
  async getGroups(userId: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [memberships, total] = await Promise.all([
      prisma.groupMember.findMany({
        where: { userId },
        include: {
          group: {
            include: {
              _count: { select: { members: true } },
              messages: {
                orderBy: { createdAt: 'desc' },
                take: 1,
              },
            },
          },
        },
        skip,
        take,
        orderBy: { group: { lastMessageAt: 'desc' } },
      }),
      prisma.groupMember.count({ where: { userId } }),
    ]);

    const groups = await Promise.all(
      memberships.map(async (m) => {
        const unreadCount = await prisma.message.count({
          where: {
            groupId: m.group.id,
            senderId: { not: userId },
            NOT: { readBy: { has: userId } },
          },
        });

        return {
          id: m.group.id,
          name: m.group.name,
          avatar: m.group.avatar,
          memberCount: m.group._count.members,
          role: m.role,
          lastMessage: m.group.messages[0]
            ? await this.formatMessage(m.group.messages[0], userId)
            : null,
          unreadCount,
          lastMessageAt: m.group.lastMessageAt,
        };
      })
    );

    return {
      data: groups,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // Get group messages
  async getGroupMessages(groupId: string, userId: string, page?: number, limit?: number) {
    // Verify user is member
    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });

    if (!membership) {
      throw new AppError('Not a member of this group', 403);
    }

    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [messages, total] = await Promise.all([
      prisma.message.findMany({
        where: { groupId },
        include: { sender: true },
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.message.count({ where: { groupId } }),
    ]);

    // Mark as read
    await prisma.message.updateMany({
      where: {
        groupId,
        senderId: { not: userId },
        NOT: { readBy: { has: userId } },
      },
      data: {
        readBy: { push: userId },
      },
    });

    return {
      data: await Promise.all(messages.map((m) => this.formatMessage(m, userId))),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // Send group message
  async sendGroupMessage(
    groupId: string,
    senderId: string,
    data: SendMessageRequest
  ): Promise<MessageResponse> {
    // Verify membership
    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: senderId } },
    });

    if (!membership) {
      throw new AppError('Not a member of this group', 403);
    }

    const message = await prisma.message.create({
      data: {
        senderId,
        groupId,
        content: data.content,
        mediaUrls: data.mediaUrls || [],
        mediaTypes: data.mediaTypes || [],
        messageType: data.messageType || 'TEXT',
        replyToId: data.replyToId,
        deliveredTo: [senderId],
      },
      include: { sender: true },
    });

    // Update group last message time
    await prisma.group.update({
      where: { id: groupId },
      data: { lastMessageAt: new Date() },
    });

    const formattedMessage = await this.formatMessage(message, senderId);

    // Emit socket event to group
    try {
      socketService.emitNewMessage(formattedMessage, undefined, groupId);
    } catch (error) {
      console.error('Socket emit error:', error);
    }

    return formattedMessage;
  }

  // Add member to group
  async addGroupMember(groupId: string, userId: string, memberId: string): Promise<void> {
    // Verify user is admin
    const userMembership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });

    if (!userMembership || !['ADMIN', 'MODERATOR'].includes(userMembership.role)) {
      throw new AppError('Not authorized', 403);
    }

    // Check if already member
    const existing = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: memberId } },
    });

    if (existing) {
      throw new AppError('Already a member', 400);
    }

    await prisma.groupMember.create({
      data: {
        groupId,
        userId: memberId,
        role: 'MEMBER',
      },
    });

    const group = await prisma.group.findUnique({
      where: { id: groupId },
      select: { name: true },
    });

    await prisma.notification.create({
      data: {
        receiverId: memberId,
        senderId: userId,
        type: 'GROUP_INVITE',
        title: 'Added to Group',
        body: `You were added to "${group?.name}"`,
        data: { groupId },
      },
    });
  }

  // Remove member from group
  async removeGroupMember(groupId: string, userId: string, memberId: string): Promise<void> {
    const userMembership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });

    // Can remove self or if admin/moderator
    if (userId !== memberId && (!userMembership || !['ADMIN', 'MODERATOR'].includes(userMembership.role))) {
      throw new AppError('Not authorized', 403);
    }

    await prisma.groupMember.delete({
      where: { groupId_userId: { groupId, userId: memberId } },
    });
  }

  // Join group by invite code
  async joinGroupByCode(userId: string, inviteCode: string): Promise<any> {
    const group = await prisma.group.findUnique({
      where: { inviteCode },
    });

    if (!group) {
      throw new AppError('Invalid invite code', 404);
    }

    const existing = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId } },
    });

    if (existing) {
      throw new AppError('Already a member', 400);
    }

    await prisma.groupMember.create({
      data: {
        groupId: group.id,
        userId,
        role: 'MEMBER',
      },
    });

    return { groupId: group.id, name: group.name };
  }

  // Mark message as read
  async markAsRead(messageId: string, userId: string): Promise<void> {
    const message = await prisma.message.findUnique({
      where: { id: messageId },
    });

    if (!message) return;

    if (!message.readBy.includes(userId)) {
      await prisma.message.update({
        where: { id: messageId },
        data: {
          readBy: { push: userId },
        },
      });

      // Emit read receipt
      try {
        socketService.emitMessageRead(messageId, userId);
      } catch (error) {
        console.error('Socket emit error:', error);
      }
    }
  }

  // Delete message
  async deleteMessage(messageId: string, userId: string): Promise<void> {
    const message = await prisma.message.findUnique({
      where: { id: messageId },
    });

    if (!message) {
      throw new AppError('Message not found', 404);
    }

    if (message.senderId !== userId) {
      throw new AppError('Not authorized', 403);
    }

    await prisma.message.update({
      where: { id: messageId },
      data: {
        isDeleted: true,
        content: null,
        mediaUrls: [],
      },
    });
  }

  // Helper to format message
  private async formatMessage(message: any, userId: string): Promise<MessageResponse> {
    let replyTo: MessageResponse | undefined;

    if (message.replyToId) {
      const replyMessage = await prisma.message.findUnique({
        where: { id: message.replyToId },
        include: { sender: true },
      });
      if (replyMessage) {
        replyTo = await this.formatMessage(replyMessage, userId);
      }
    }

    return {
      id: message.id,
      sender: sanitizeUser(message.sender),
      content: message.isDeleted ? null : message.content,
      mediaUrls: message.isDeleted ? [] : message.mediaUrls,
      mediaTypes: message.mediaTypes,
      messageType: message.messageType,
      replyTo,
      isEdited: message.isEdited,
      isDeleted: message.isDeleted,
      isRead: message.readBy.includes(userId) || message.senderId === userId,
      isDelivered: message.deliveredTo.length > 1 || message.senderId === userId,
      createdAt: message.createdAt,
    };
  }
}

export const messagingService = new MessagingService();
