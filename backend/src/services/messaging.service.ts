import prisma from '../config/database.js';
import { sendCallInvitePush } from './firebase.service.js';
import { SendMemoRequest, CreateGroupRequest, MemoResponse, ConversationResponse } from '../types/index.js';
import { 
  sanitizeUser, 
  AppError, 
  parsePagination, 
  createPaginationMeta,
  generateInviteCode,
  sanitizeUserWithContext
} from '../utils/helpers.js';
import { socketService } from './socket.service.js';

export class MessagingService {
  // ============================================
  // DIRECT MEMOS
  // ============================================

  // Get or create conversation
  async getOrCreateConversation(userId: string, otherUserId: string): Promise<string> {
    if (userId === otherUserId) {
      throw new AppError('Cannot send memos to yourself', 400);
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
      throw new AppError('Cannot send memos to this user', 400);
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
          memos: {
            include: { sender: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        skip,
        take,
        orderBy: { lastMemoAt: 'desc' },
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
        const lastMemo = conv.memos[0];

        // Count unread memos
        const unreadCount = await prisma.memo.count({
          where: {
            conversationId: conv.id,
            senderId: { not: userId },
            NOT: { readBy: { has: userId } },
          },
        });

        return {
          id: conv.id,
          otherUser: sanitizeUserWithContext(otherUser, "standard"),
          lastMemo: lastMemo ? await this.formatMemo(lastMemo, userId) : null,
          unreadCount,
          lastMemoAt: conv.lastMemoAt,
        };
      })
    );

    return {
      data: formattedConversations,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // Get conversation memos
  async getConversationMemos(conversationId: string, userId: string, page?: number, limit?: number) {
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

    const [memos, total] = await Promise.all([
      prisma.memo.findMany({
        where: { conversationId },
        include: { sender: true },
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.memo.count({ where: { conversationId } }),
    ]);

    // Mark memos as read
    await prisma.memo.updateMany({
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
      data: await Promise.all(memos.map((m) => this.formatMemo(m, userId))),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // Send direct memo
  async sendDirectMemo(
    conversationId: string,
    senderId: string,
    data: SendMemoRequest
  ): Promise<MemoResponse> {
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

    const memoType = data.memoType && data.memoType !== "CALL" ? data.memoType : undefined;

    const memo = await prisma.memo.create({
      data: {
        senderId,
        conversationId,
        content: data.content,
        mediaUrls: data.mediaUrls || [],
        mediaTypes: data.mediaTypes || [],
        memoType: memoType || 'TEXT',
        replyToId: data.replyToId,
        deliveredTo: [senderId],
      },
      include: { sender: true },
    });

    // Update conversation last memo time
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMemoAt: new Date() },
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
        type: 'MEMO',
        title: 'New Memo',
        body: data.content?.substring(0, 100) || 'Sent media',
        data: { conversationId, memoId: memo.id },
      },
    });

    // Emit socket event
    const formattedMemo = await this.formatMemo(memo, senderId);
    try {
      socketService.emitNewMemo(formattedMemo, conversationId, undefined, receiverId);
    } catch (error) {
      console.error('Socket emit error:', error);
    }

    return formattedMemo;
  }

  // Relay call invite via backend when caller socket is unavailable.
  async relayCallInvite(
    conversationId: string,
    fromUserId: string,
    toUserId: string,
    mode: 'voice' | 'video'
  ): Promise<{ deliveredRealtime: boolean }> {
    const conversation = await prisma.conversation.findFirst({
      where: {
        id: conversationId,
        OR: [{ initiatorId: fromUserId }, { receiverId: fromUserId }],
      },
      select: {
        initiatorId: true,
        receiverId: true,
      },
    });

    if (!conversation) {
      throw new AppError('Conversation not found', 404);
    }

    const expectedPeerId =
      conversation.initiatorId === fromUserId ? conversation.receiverId : conversation.initiatorId;
    if (expectedPeerId !== toUserId) {
      throw new AppError('Invalid call invite target user', 400);
    }

    const callPayload = {
      conversationId,
      fromUserId,
      mode,
      createdAt: new Date().toISOString(),
    };

    socketService.emitToUser(toUserId, 'call:invite', callPayload);

    // FCM push for Android when recipient is backgrounded or killed
    const recipient = await prisma.user.findUnique({
      where: { id: toUserId },
      select: { fcmToken: true, displayName: true, username: true },
    });
    const sender = await prisma.user.findUnique({
      where: { id: fromUserId },
      select: { displayName: true, username: true },
    });
    if (recipient?.fcmToken) {
      const callerName = sender?.displayName || sender?.username || fromUserId;
      void sendCallInvitePush(recipient.fcmToken, {
        callerName,
        callerId:       fromUserId,
        conversationId,
        mode,
      });
    }

    return { deliveredRealtime: socketService.isUserOnline(toUserId) };
  }

  // ============================================
  // GROUP MEMOS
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
              memos: {
                orderBy: { createdAt: 'desc' },
                take: 1,
              },
            },
          },
        },
        skip,
        take,
        orderBy: { group: { lastMemoAt: 'desc' } },
      }),
      prisma.groupMember.count({ where: { userId } }),
    ]);

    const groups = await Promise.all(
      memberships.map(async (m) => {
        const unreadCount = await prisma.memo.count({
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
          lastMemo: m.group.memos[0]
            ? await this.formatMemo(m.group.memos[0], userId)
            : null,
          unreadCount,
          lastMemoAt: m.group.lastMemoAt,
        };
      })
    );

    return {
      data: groups,
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // Get group memos
  async getGroupMemos(groupId: string, userId: string, page?: number, limit?: number) {
    // Verify user is member
    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });

    if (!membership) {
      throw new AppError('Not a member of this group', 403);
    }

    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [memos, total] = await Promise.all([
      prisma.memo.findMany({
        where: { groupId },
        include: { sender: true },
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.memo.count({ where: { groupId } }),
    ]);

    // Mark as read
    await prisma.memo.updateMany({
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
      data: await Promise.all(memos.map((m) => this.formatMemo(m, userId))),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  // Send group memo
  async sendGroupMemo(
    groupId: string,
    senderId: string,
    data: SendMemoRequest
  ): Promise<MemoResponse> {
    // Verify membership
    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: senderId } },
    });

    if (!membership) {
      throw new AppError('Not a member of this group', 403);
    }

    const memoType = data.memoType && data.memoType !== "CALL" ? data.memoType : undefined;

    const memo = await prisma.memo.create({
      data: {
        senderId,
        groupId,
        content: data.content,
        mediaUrls: data.mediaUrls || [],
        mediaTypes: data.mediaTypes || [],
        memoType: memoType || 'TEXT',
        replyToId: data.replyToId,
        deliveredTo: [senderId],
      },
      include: { sender: true },
    });

    // Update group last memo time
    await prisma.group.update({
      where: { id: groupId },
      data: { lastMemoAt: new Date() },
    });

    const formattedMemo = await this.formatMemo(memo, senderId);

    // Emit socket event to group
    try {
      socketService.emitNewMemo(formattedMemo, undefined, groupId);
    } catch (error) {
      console.error('Socket emit error:', error);
    }

    return formattedMemo;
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

  // Mark memo as read
  async markMemoAsRead(memoId: string, userId: string): Promise<void> {
    const memo = await prisma.memo.findUnique({
      where: { id: memoId },
    });

    if (!memo) return;

    if (!memo.readBy.includes(userId)) {
      await prisma.memo.update({
        where: { id: memoId },
        data: {
          readBy: { push: userId },
        },
      });

      // Emit read receipt
      try {
        socketService.emitMemoRead(memoId, userId);
      } catch (error) {
        console.error('Socket emit error:', error);
      }
    }
  }

  // Delete memo
  async deleteMemo(memoId: string, userId: string): Promise<void> {
    const memo = await prisma.memo.findUnique({
      where: { id: memoId },
    });

    if (!memo) {
      throw new AppError('Memo not found', 404);
    }

    if (memo.senderId !== userId) {
      throw new AppError('Not authorized', 403);
    }

    await prisma.memo.update({
      where: { id: memoId },
      data: {
        isDeleted: true,
        content: null,
        mediaUrls: [],
      },
    });
  }

  // Helper to format memo
  private async formatMemo(memo: any, userId: string): Promise<MemoResponse> {
    const readBy = Array.isArray(memo.readBy) ? memo.readBy : [];
    const deliveredTo = Array.isArray(memo.deliveredTo) ? memo.deliveredTo : [];
    const mediaUrls = Array.isArray(memo.mediaUrls) ? memo.mediaUrls : [];
    const mediaTypes = Array.isArray(memo.mediaTypes) ? memo.mediaTypes : [];

    let replyTo: MemoResponse | undefined;

    if (memo.replyToId) {
      const replyMemo = await prisma.memo.findUnique({
        where: { id: memo.replyToId },
        include: { sender: true },
      });
      if (replyMemo) {
        replyTo = await this.formatMemo(replyMemo, userId);
      }
    }

    return {
      id: memo.id,
      sender: sanitizeUserWithContext(memo.sender, "standard"),
      content: memo.isDeleted ? null : memo.content,
      mediaUrls: memo.isDeleted ? [] : mediaUrls,
      mediaTypes,
      memoType: memo.memoType,
      conversationId: memo.conversationId ?? null,
      groupId: memo.groupId ?? null,
      replyTo,
      isEdited: memo.isEdited,
      isDeleted: memo.isDeleted,
      isRead: readBy.includes(userId) || memo.senderId === userId,
      isDelivered: deliveredTo.length > 1 || memo.senderId === userId,
      createdAt: memo.createdAt,
    };
  }
}

export const messagingService = new MessagingService();
