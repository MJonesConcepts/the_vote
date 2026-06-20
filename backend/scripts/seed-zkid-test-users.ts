import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import process from "node:process";

const prisma = new PrismaClient();

const DEFAULT_PASSWORD = "IswiLincTest123";
const REQUIRED_ALLOW_FLAG = "ALLOW_STAGING_TEST_USERS";

const users = [
  {
    email: "zkid-a10-01@test.iswi.local",
    username: "zkid_a10_01",
    displayName: "ZKID Android 10 Test 01",
  },
  {
    email: "zkid-a10-02@test.iswi.local",
    username: "zkid_a10_02",
    displayName: "ZKID Android 10 Test 02",
  },
  {
    email: "zkid-current-01@test.iswi.local",
    username: "zkid_current_01",
    displayName: "ZKID Current Android Test 01",
  },
  {
    email: "zkid-current-02@test.iswi.local",
    username: "zkid_current_02",
    displayName: "ZKID Current Android Test 02",
  },
];

function requireExplicitStagingIntent() {
  if ((process.env[REQUIRED_ALLOW_FLAG] || "").toLowerCase() !== "true") {
    throw new Error(
      `Refusing to seed ZKID test users. Set ${REQUIRED_ALLOW_FLAG}=true when running this on staging.`
    );
  }
}

async function resetAuthArtifacts(userId: string) {
  await prisma.$transaction([
    prisma.refreshToken.deleteMany({ where: { userId } }),
    prisma.emailVerificationToken.deleteMany({ where: { userId } }),
    prisma.zkidProofAuditEvent.deleteMany({ where: { userId } }),
  ]);
}

async function main() {
  requireExplicitStagingIntent();

  const password = process.env.ZKID_TEST_USER_PASSWORD || DEFAULT_PASSWORD;
  if (password.length < 8) {
    throw new Error("ZKID_TEST_USER_PASSWORD must be at least 8 characters.");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  console.log("Creating/resetting verified ZKID Android test users...");
  for (const user of users) {
    const record = await prisma.user.upsert({
      where: { email: user.email },
      update: {
        username: user.username,
        displayName: user.displayName,
        password: passwordHash,
        emailVerified: true,
        isVerified: true,
        location: "Staging Lab",
        timeZone: "Africa/Johannesburg",
      },
      create: {
        email: user.email,
        username: user.username,
        displayName: user.displayName,
        password: passwordHash,
        emailVerified: true,
        isVerified: true,
        location: "Staging Lab",
        timeZone: "Africa/Johannesburg",
      },
      select: {
        id: true,
        email: true,
        username: true,
      },
    });

    await resetAuthArtifacts(record.id);
    console.log(`- ${record.email} (${record.username})`);
  }

  console.log("");
  console.log("Done. These accounts are email-verified and ready for Android ZKID login testing.");
  console.log(`Password: ${password}`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
