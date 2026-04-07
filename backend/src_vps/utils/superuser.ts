import bcrypt from "bcryptjs";
import prisma from "../config/database.js";
import config from "../config/index.js";

export async function ensureSuperuser() {
  const { email, username, password, displayName, standardAvatar } = config.superuser;

  if (!email || !username || !password) {
    return null;
  }

  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: email.toLowerCase() }, { username: username.toLowerCase() }] },
  });

  if (existing) {
    if (existing.role !== "SUPERUSER") {
      await prisma.user.update({
        where: { id: existing.id },
        data: { role: "SUPERUSER" as any },
      });
    }
    return existing;
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const created = await prisma.user.create({
    data: {
      email: email.toLowerCase(),
      username: username.toLowerCase(),
      displayName: displayName || "Superuser",
      location: "System",
      timeZone: "UTC",
      password: passwordHash,
      avatar: standardAvatar || null,
      role: "SUPERUSER" as any,
      isVerified: true,
    },
  });

  return created;
}

export async function ensureSuperuserConnectionsForUser(userId: string) {
  const superuser = await prisma.user.findFirst({
    where: { role: "SUPERUSER" as any },
    select: { id: true },
  });

  if (!superuser || superuser.id === userId) return;

  await prisma.follow.deleteMany({
    where: {
      OR: [
        { followerId: superuser.id, followingId: superuser.id },
        { followerId: userId, followingId: userId },
      ],
    },
  });

  const [userFollowsSuper, superFollowsUser] = await Promise.all([
    prisma.follow.findFirst({
      where: { followerId: userId, followingId: superuser.id },
      select: { id: true },
    }),
    prisma.follow.findFirst({
      where: { followerId: superuser.id, followingId: userId },
      select: { id: true },
    }),
  ]);

  if (!userFollowsSuper) {
    await prisma.follow.create({ data: { followerId: userId, followingId: superuser.id } });
  }

  if (!superFollowsUser) {
    await prisma.follow.create({ data: { followerId: superuser.id, followingId: userId } });
  }
}

export async function ensureSuperuserFollowsAll() {
  const superuser = await prisma.user.findFirst({
    where: { role: "SUPERUSER" as any },
    select: { id: true },
  });

  if (!superuser) return;

  const users = await prisma.user.findMany({
    where: { id: { not: superuser.id } },
    select: { id: true },
  });

  for (const user of users) {
    await ensureSuperuserConnectionsForUser(user.id);
  }
}
