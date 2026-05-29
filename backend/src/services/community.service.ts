import { PrismaClient } from "@prisma/client";
import { AppError } from "../utils/helpers.js";
import config from "../config/index.js";
import { blockchain } from "./blockchain.service.js";

const prisma = new PrismaClient();

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60);
}

async function uniqueSlug(base: string): Promise<string> {
  let slug = base;
  let attempt = 0;
  while (true) {
    const existing = await prisma.community.findUnique({ where: { slug } });
    if (!existing) return slug;
    attempt++;
    slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
    if (attempt > 10) throw new AppError("Could not generate unique slug", 500);
  }
}

function normalizedList(values?: string[] | null) {
  return (values ?? []).map((v) => v.trim().toLowerCase()).filter(Boolean);
}

function calculateAge(dateOfBirth: Date) {
  const today = new Date();
  let age = today.getFullYear() - dateOfBirth.getFullYear();
  const monthDelta = today.getMonth() - dateOfBirth.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < dateOfBirth.getDate())) age--;
  return age;
}

const MEMBER_SELECT = {
  id: true,
  userId: true,
  role: true,
  status: true,
  joinedAt: true,
  user: { select: { id: true, username: true, displayName: true, avatar: true } },
};

const COMMUNITY_SELECT = {
  id: true,
  slug: true,
  name: true,
  description: true,
  avatar: true,
  coverImage: true,
  rules: true,
  isPublic: true,
  inviteCode: true,
  memberCount: true,
  primerSuperuserId: true,
  primerSuperuser: { select: { id: true, username: true, displayName: true, avatar: true } },
  requiresApproval: true,
  minAge: true,
  maxAge: true,
  allowedNationalities: true,
  allowedRegions: true,
  createdAt: true,
  creator: { select: { id: true, username: true, displayName: true, avatar: true } },
};

export class CommunityService {
  private async assertMember(communityId: string, userId: string, minRole?: "MODERATOR" | "ADMIN") {
    const membership = await prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    if (!membership || membership.status !== "APPROVED") throw new AppError("Not an approved community member", 403);
    if (minRole) {
      const rank = { MEMBER: 0, MODERATOR: 1, ADMIN: 2 };
      if ((rank[membership.role as keyof typeof rank] ?? 0) < rank[minRole]) {
        throw new AppError("Insufficient permissions", 403);
      }
    }
    return membership;
  }

  private async assertAccess(communityId: string, userId?: string) {
    const community = await prisma.community.findUnique({ where: { id: communityId } });
    if (!community) throw new AppError("Community not found", 404);
    if (!community.isPublic) {
      if (!userId) throw new AppError("Community is private", 403);
      await this.assertMember(communityId, userId);
    }
    return community;
  }

  async list(userId?: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const where = userId
      ? {
          OR: [
            { isPublic: true },
            { members: { some: { userId, status: "APPROVED" } } },
          ],
        }
      : { isPublic: true };

    const [data, total] = await Promise.all([
      prisma.community.findMany({
        where,
        select: COMMUNITY_SELECT,
        orderBy: { memberCount: "desc" },
        skip,
        take: limit,
      }),
      prisma.community.count({ where }),
    ]);

    return {
      data: data.map((c) => ({ ...c, isMember: false })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasMore: skip + data.length < total },
    };
  }

  async getMine(userId: string) {
    const memberships = await prisma.communityMember.findMany({
      where: { userId, status: "APPROVED" },
      include: { community: { select: COMMUNITY_SELECT } },
      orderBy: { joinedAt: "desc" },
    });
    return Promise.all(memberships.map(async (m) => {
      return { ...m.community, role: m.role, membershipStatus: m.status, hasPrimerSuperuser: !!m.community.primerSuperuserId };
    }));
  }

  async getById(communityId: string, userId?: string) {
    const community = await prisma.community.findUnique({
      where: { id: communityId },
      select: {
        ...COMMUNITY_SELECT,
        members: {
          select: MEMBER_SELECT,
          orderBy: { joinedAt: "asc" },
          take: 10,
        },
      },
    });
    if (!community) throw new AppError("Community not found", 404);
    if (!community.isPublic) {
      if (!userId) throw new AppError("Community is private", 403);
      const m = await prisma.communityMember.findUnique({
        where: { communityId_userId: { communityId, userId } },
      });
      if (!m || m.status !== "APPROVED") throw new AppError("Community is private", 403);
    }
    const membership = userId
      ? await prisma.communityMember.findUnique({
          where: { communityId_userId: { communityId, userId } },
        })
      : null;
    return {
      ...community,
      role: membership?.status === "APPROVED" ? membership.role : null,
      isMember: membership?.status === "APPROVED",
      membershipStatus: membership?.status ?? null,
      hasPrimerSuperuser: !!community.primerSuperuserId,
    };
  }

  async getBySlug(slug: string, userId?: string) {
    const community = await prisma.community.findUnique({ where: { slug } });
    if (!community) throw new AppError("Community not found", 404);
    return this.getById(community.id, userId);
  }

  async create(userId: string, data: {
    name: string;
    description?: string;
    isPublic?: boolean;
    rules?: string;
    avatar?: string;
    coverImage?: string;
  }) {
    const base = slugify(data.name);
    if (!base) throw new AppError("Invalid community name", 400);
    const slug = await uniqueSlug(base);
    const inviteCode = Math.random().toString(36).slice(2, 10).toUpperCase();

    const community = await prisma.$transaction(async (tx) => {
      const c = await tx.community.create({
        data: {
          creatorId: userId,
          name: data.name.trim(),
          slug,
          description: data.description?.trim(),
          isPublic: data.isPublic ?? true,
          rules: data.rules?.trim(),
          avatar: data.avatar,
          coverImage: data.coverImage,
          inviteCode,
          memberCount: 1,
          requiresApproval: true,
        },
        select: COMMUNITY_SELECT,
      });
      await tx.communityMember.create({
        data: { communityId: c.id, userId, role: "ADMIN" },
      });
      return c;
    });

    return { ...community, role: "ADMIN", isMember: true };
  }

  async update(communityId: string, userId: string, data: {
    name?: string;
    description?: string;
    isPublic?: boolean;
    rules?: string;
    avatar?: string;
    coverImage?: string;
    requiresApproval?: boolean;
    minAge?: number | null;
    maxAge?: number | null;
    allowedNationalities?: string[];
    allowedRegions?: string[];
  }) {
    await this.assertMember(communityId, userId, "ADMIN");
    const community = await prisma.community.update({
      where: { id: communityId },
      data: {
        ...(data.name && { name: data.name.trim() }),
        ...(data.description !== undefined && { description: data.description?.trim() }),
        ...(data.isPublic !== undefined && { isPublic: data.isPublic }),
        ...(data.rules !== undefined && { rules: data.rules?.trim() }),
        ...(data.avatar !== undefined && { avatar: data.avatar }),
        ...(data.coverImage !== undefined && { coverImage: data.coverImage }),
        ...(data.requiresApproval !== undefined && { requiresApproval: data.requiresApproval }),
        ...(data.minAge !== undefined && { minAge: data.minAge }),
        ...(data.maxAge !== undefined && { maxAge: data.maxAge }),
        ...(data.allowedNationalities !== undefined && { allowedNationalities: data.allowedNationalities }),
        ...(data.allowedRegions !== undefined && { allowedRegions: data.allowedRegions }),
      },
      select: COMMUNITY_SELECT,
    });
    return community;
  }

  async delete(communityId: string, userId: string) {
    await this.assertMember(communityId, userId, "ADMIN");
    await prisma.$transaction([
      prisma.communityMember.deleteMany({ where: { communityId } }),
      prisma.post.updateMany({ where: { communityId }, data: { communityId: null } }),
      prisma.draft.updateMany({ where: { communityId }, data: { communityId: null } }),
      prisma.primer.updateMany({ where: { communityId }, data: { communityId: null } }),
      prisma.proposition.updateMany({ where: { communityId }, data: { communityId: null } }),
      prisma.community.delete({ where: { id: communityId } }),
    ]);
  }

  async join(communityId: string, userId: string, inviteCode?: string) {
    const community = await prisma.community.findUnique({ where: { id: communityId } });
    if (!community) throw new AppError("Community not found", 404);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { location: true, region: true, nationality: true, dateOfBirth: true },
    });
    if (!user) throw new AppError("User not found", 404);

    const existing = await prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    if (existing) {
      if (existing.status === "PENDING") return { status: "PENDING" };
      throw new AppError("Already a member", 400);
    }

    if (!community.isPublic) {
      if (!inviteCode || inviteCode.toUpperCase() !== community.inviteCode) {
        throw new AppError("Invalid invite code", 403);
      }
    }

    const allowedRegions = normalizedList(community.allowedRegions);
    if (allowedRegions.length) {
      const userRegions = normalizedList([user.region ?? "", user.location ?? ""]);
      if (!userRegions.some((value) => allowedRegions.includes(value))) {
        throw new AppError("This community is restricted to approved regions", 403);
      }
    }

    const allowedNationalities = normalizedList(community.allowedNationalities);
    if (allowedNationalities.length) {
      const nationality = user.nationality?.trim().toLowerCase();
      if (!nationality || !allowedNationalities.includes(nationality)) {
        throw new AppError("This community is restricted to approved nationalities", 403);
      }
    }

    if (community.minAge !== null || community.maxAge !== null) {
      if (!user.dateOfBirth) throw new AppError("Date of birth is required to join this community", 403);
      const age = calculateAge(user.dateOfBirth);
      if (community.minAge !== null && age < community.minAge) throw new AppError("You do not meet this community's minimum age requirement", 403);
      if (community.maxAge !== null && age > community.maxAge) throw new AppError("You do not meet this community's maximum age requirement", 403);
    }

    const status = community.requiresApproval ? "PENDING" : "APPROVED";
    await prisma.$transaction([
      prisma.communityMember.create({ data: { communityId, userId, role: "MEMBER", status } }),
      ...(status === "APPROVED"
        ? [prisma.community.update({ where: { id: communityId }, data: { memberCount: { increment: 1 } } })]
        : []),
    ]);
    return { status };
  }

  async leave(communityId: string, userId: string) {
    const membership = await this.assertMember(communityId, userId);
    if (membership.role === "ADMIN") {
      const otherAdmins = await prisma.communityMember.count({
        where: { communityId, role: "ADMIN", NOT: { userId } },
      });
      if (otherAdmins === 0) throw new AppError("Transfer admin role before leaving", 400);
    }
    await prisma.$transaction([
      prisma.communityMember.delete({ where: { communityId_userId: { communityId, userId } } }),
      ...(membership.status === "APPROVED"
        ? [prisma.community.update({ where: { id: communityId }, data: { memberCount: { decrement: 1 } } })]
        : []),
    ]);
  }

  async inviteUsers(communityId: string, inviterId: string, userIds: string[]) {
    await this.assertMember(communityId, inviterId);
    const community = await prisma.community.findUnique({ where: { id: communityId }, select: { name: true, inviteCode: true } });
    if (!community) throw new AppError("Community not found", 404);
    const inviter = await prisma.user.findUnique({ where: { id: inviterId }, select: { displayName: true, username: true } });
    const inviterName = inviter?.displayName || inviter?.username || "A member";
    await Promise.all(userIds.map(userId =>
      prisma.notification.create({
        data: {
          receiverId: userId,
          senderId: inviterId,
          type: "COMMUNITY_INVITE",
          title: `You're invited to join ${community.name}`,
          body: `${inviterName} invited you to join the community "${community.name}"`,
          data: { communityId, communityName: community.name, inviteCode: community.inviteCode },
        },
      })
    ));
    return { invited: userIds.length };
  }

  async getMembers(communityId: string, userId: string, page = 1, limit = 30) {
    await this.assertAccess(communityId, userId);
    const viewer = await prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId } },
      select: { role: true, status: true },
    });
    const canAdmin = viewer?.role === "ADMIN" && viewer.status === "APPROVED";
    const skip = (page - 1) * limit;
    const where = canAdmin ? { communityId } : { communityId, status: "APPROVED" };
    const [data, total] = await Promise.all([
      prisma.communityMember.findMany({
        where,
        select: MEMBER_SELECT,
        orderBy: [{ status: "desc" }, { role: "asc" }, { joinedAt: "asc" }],
        skip,
        take: limit,
      }),
      prisma.communityMember.count({ where }),
    ]);
    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasMore: skip + data.length < total } };
  }

  async updateMemberRole(communityId: string, userId: string, targetUserId: string, role: string) {
    await this.assertMember(communityId, userId, "ADMIN");
    if (!["MEMBER", "MODERATOR", "ADMIN"].includes(role)) throw new AppError("Invalid role", 400);
    await prisma.communityMember.update({
      where: { communityId_userId: { communityId, userId: targetUserId } },
      data: { role },
    });
    return this.getById(communityId, userId);
  }

  async updatePrimerSuperuser(communityId: string, userId: string, targetUserId: string | null) {
    await this.assertMember(communityId, userId, "ADMIN");
    if (targetUserId) {
      const membership = await prisma.communityMember.findUnique({
        where: { communityId_userId: { communityId, userId: targetUserId } },
      });
      if (!membership || membership.status !== "APPROVED") throw new AppError("Clerk must be an approved community member", 400);
    }
    await prisma.community.update({
      where: { id: communityId },
      data: { primerSuperuserId: targetUserId },
    });
    return this.getById(communityId, userId);
  }

  async updateMemberStatus(communityId: string, userId: string, targetUserId: string, status: string) {
    await this.assertMember(communityId, userId, "ADMIN");
    if (!["APPROVED", "PENDING", "REJECTED"].includes(status)) throw new AppError("Invalid status", 400);
    const existing = await prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId: targetUserId } },
    });
    if (!existing) throw new AppError("Membership not found", 404);
    await prisma.$transaction([
      prisma.communityMember.update({
        where: { communityId_userId: { communityId, userId: targetUserId } },
        data: { status },
      }),
      ...(existing.status !== "APPROVED" && status === "APPROVED"
        ? [prisma.community.update({ where: { id: communityId }, data: { memberCount: { increment: 1 } } })]
        : []),
      ...(existing.status === "APPROVED" && status !== "APPROVED"
        ? [prisma.community.update({ where: { id: communityId }, data: { memberCount: { decrement: 1 } } })]
        : []),
    ]);
  }

  async removeMember(communityId: string, userId: string, targetUserId: string) {
    await this.assertMember(communityId, userId, "MODERATOR");
    await prisma.$transaction([
      prisma.communityMember.delete({
        where: { communityId_userId: { communityId, userId: targetUserId } },
      }),
      prisma.community.update({ where: { id: communityId }, data: { memberCount: { decrement: 1 } } }),
    ]);
  }

  async getPosts(communityId: string, userId: string, page = 1, limit = 20) {
    await this.assertAccess(communityId, userId);
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      prisma.post.findMany({
        where: { communityId },
        include: {
          author: { select: { id: true, username: true, displayName: true, avatar: true } },
          _count: { select: { yays: true, nays: true, comments: true } },
          yays: { where: { userId }, select: { id: true } },
          nays: { where: { userId }, select: { id: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.post.count({ where: { communityId } }),
    ]);
    const annotated = data.map(({ yays, nays, ...post }) => ({
      ...post,
      hasYayed: yays.length > 0,
      hasNayed: nays.length > 0,
    }));
    return { data: annotated, pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasMore: skip + data.length < total } };
  }

  async createPost(communityId: string, userId: string, data: { content: string; mediaUrls?: string[]; mediaTypes?: string[] }) {
    await this.assertMember(communityId, userId);
    const community = await prisma.community.findUnique({ where: { id: communityId }, select: { id: true, name: true } });
    const post = await prisma.post.create({
      data: {
        authorId: userId,
        communityId,
        content: data.content.trim(),
        mediaUrls: data.mediaUrls ?? [],
        mediaTypes: data.mediaTypes ?? [],
        visibility: "COMMUNITY",
      },
      include: {
        author: { select: { id: true, username: true, displayName: true, avatar: true } },
        _count: { select: { yays: true, nays: true, comments: true } },
      },
    });
    if (community) blockchain.postCreated(post.id, userId, post.content.slice(0, 80), [], community);
    return post;
  }

  async getPrimers(communityId: string, userId: string, page = 1, limit = 20) {
    await this.assertMember(communityId, userId);
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      prisma.primer.findMany({
        where: { communityId, status: "ACTIVE", isArchived: false },
        include: {
          author: { select: { id: true, username: true, displayName: true, avatar: true, isVerified: true } },
          _count: { select: { yays: true, nays: true, comments: true } },
          yays: { where: { userId }, select: { id: true } },
          nays: { where: { userId }, select: { id: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.primer.count({ where: { communityId, status: "ACTIVE", isArchived: false } }),
    ]);
    const annotated = data.map(({ yays, nays, ...p }) => ({
      ...p,
      hasYayed: yays.length > 0,
      hasNayed: nays.length > 0,
    }));
    return { data: annotated, pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasMore: skip + data.length < total } };
  }

  async createPrimer(communityId: string, userId: string, data: {
    title?: string;
    content: string;
    mediaUrls?: string[];
    mediaTypes?: string[];
    category?: string;
    tags?: string[];
    options?: string[];
    allowTextResponse?: boolean;
    isAnonymous?: boolean;
  }) {
    await this.assertMember(communityId, userId);
    const community = await prisma.community.findUnique({ where: { id: communityId }, select: { id: true, name: true, primerSuperuserId: true } });
    if (community?.primerSuperuserId !== userId) throw new AppError("Only the community Clerk can create primers", 403);
    const primer = await prisma.primer.create({
      data: {
        authorId: userId,
        communityId,
        title: data.title?.trim() || "Untitled",
        content: data.content.trim(),
        mediaUrls: data.mediaUrls ?? [],
        mediaTypes: data.mediaTypes ?? [],
        category: data.category,
        tags: data.tags ?? [],
        options: data.options ?? [],
        allowTextResponse: data.allowTextResponse ?? false,
        isAnonymous: data.isAnonymous ?? false,
        visibility: "COMMUNITY",
      },
      include: {
        author: { select: { id: true, username: true, displayName: true, avatar: true, isVerified: true } },
        _count: { select: { yays: true, nays: true, comments: true } },
      },
    });
    if (community) blockchain.primerCreated(primer.id, userId, primer.title, community);
    return primer;
  }

  async getDrafts(communityId: string, userId: string, page = 1, limit = 20) {
    await this.assertMember(communityId, userId);
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      prisma.draft.findMany({
        where: { communityId, isArchived: false },
        include: {
          author: { select: { id: true, username: true, displayName: true, avatar: true } },
          _count: { select: { yays: true, nays: true, comments: true } },
          yays: { where: { userId }, select: { id: true } },
          nays: { where: { userId }, select: { id: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.draft.count({ where: { communityId, isArchived: false } }),
    ]);
    const annotated = data.map(({ yays, nays, ...d }) => ({
      ...d,
      hasYayed: yays.length > 0,
      hasNayed: nays.length > 0,
    }));
    return { data: annotated, pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasMore: skip + data.length < total } };
  }

  async createDraft(communityId: string, userId: string, data: {
    title?: string;
    content: string;
    options?: string[];
    allowTextResponse?: boolean;
  }) {
    await this.assertMember(communityId, userId);
    const community = await prisma.community.findUnique({ where: { id: communityId }, select: { id: true, name: true } });
    const draft = await prisma.draft.create({
      data: {
        authorId: userId,
        communityId,
        title: data.title?.trim(),
        content: data.content.trim(),
        options: data.options ?? ["Yes", "No", "Unsure"],
        allowTextResponse: data.allowTextResponse ?? false,
        visibility: "COMMUNITY",
      },
      include: {
        author: { select: { id: true, username: true, displayName: true, avatar: true } },
        _count: { select: { yays: true, nays: true } },
      },
    });
    if (community) blockchain.draftCreated(draft.id, userId, draft.title || draft.id, community);
    return draft;
  }

  async promoteDraft(communityId: string, userId: string, draftId: string) {
    await this.assertMember(communityId, userId, "MODERATOR");

    return prisma.$transaction(async (tx) => {
      const draft = await tx.draft.findUnique({
        where: { id: draftId, communityId },
        include: { author: true },
      });
      if (!draft) throw new AppError("Draft not found in this community", 404);
      if (draft.isArchived || draft.status !== "ACTIVE") throw new AppError("Draft is no longer active", 400);

      const votingEndsAt = new Date();
      votingEndsAt.setDate(votingEndsAt.getDate() + config.voting.propositionVotingPeriodDays);

      const options: string[] =
        Array.isArray(draft.options) && (draft.options as string[]).length >= 2
          ? (draft.options as string[])
          : ["Yes", "No", "Unsure"];

      const counter = await tx.propositionCounter.upsert({
        where: { id: "community-proposition-counter" },
        update: { lastNumber: { increment: 1 } },
        create: { id: "community-proposition-counter", lastNumber: 1 },
      });
      const propositionCode = `MP#${String(counter.lastNumber).padStart(7, "0")}`;

      const proposition = await tx.proposition.create({
        data: {
          propositionCode,
          authorId: draft.authorId,
          communityId,
          title: draft.title ?? "Untitled",
          content: draft.content,
          mediaUrls: draft.mediaUrls,
          mediaTypes: draft.mediaTypes,
          category: draft.category,
          tags: draft.tags,
          visibility: "COMMUNITY",
          allowTextResponse: draft.allowTextResponse,
          votingEndsAt,
          status: "VOTING",
          options: { create: options.map((text, order) => ({ text, order })) },
        },
        include: {
          author: { select: { id: true, username: true, displayName: true, avatar: true } },
          options: true,
        },
      });

      await tx.draft.update({
        where: { id: draftId },
        data: { status: "ARCHIVED", isArchived: true, archivedAt: new Date() },
      });

      return proposition;
    });
  }

  // Called after transaction to record blockchain (can't call inside tx)
  async promoteDraftAndRecord(communityId: string, userId: string, draftId: string) {
    const proposition = await this.promoteDraft(communityId, userId, draftId);
    const community = await prisma.community.findUnique({ where: { id: communityId }, select: { id: true, name: true } });
    if (community) blockchain.propositionCreated(proposition.id, proposition.authorId, proposition.title, community);
    return proposition;
  }

  async getPropositions(communityId: string, userId: string, page = 1, limit = 20) {
    await this.assertMember(communityId, userId);
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      prisma.proposition.findMany({
        where: { communityId },
        include: {
          author: { select: { id: true, username: true, displayName: true, avatar: true } },
          options: { orderBy: { order: "asc" } },
          _count: { select: { votes: true, yays: true, nays: true, comments: true } },
          votes: { where: { userId }, select: { optionId: true, isAnonymous: true } },
          yays: { where: { userId }, select: { id: true } },
          nays: { where: { userId }, select: { id: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.proposition.count({ where: { communityId } }),
    ]);
    const annotated = data.map(({ votes, yays, nays, ...p }) => {
      const userVote = votes[0] ?? null;
      return {
        ...p,
        hasVoted: !!userVote,
        userVoteOptionId: userVote?.optionId ?? undefined,
        userVote: userVote ?? null,
        hasYayed: yays.length > 0,
        hasNayed: nays.length > 0,
      };
    });
    return { data: annotated, pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasMore: skip + data.length < total } };
  }
}

export const communityService = new CommunityService();
