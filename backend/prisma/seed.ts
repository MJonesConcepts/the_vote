import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import process from "node:process";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting database seed for MongoDB...");

  // -----------------------------
  // Clean existing data (reverse dependency order)
  // -----------------------------
  console.log("Cleaning existing data...");

  await prisma.storyView.deleteMany();
  await prisma.story.deleteMany();

  await prisma.pollResponse.deleteMany();
  await prisma.pollOption.deleteMany();
  await prisma.poll.deleteMany();

  await prisma.notification.deleteMany();
  await prisma.report.deleteMany();

  await prisma.memo.deleteMany();
  await prisma.groupMember.deleteMany();
  await prisma.group.deleteMany();
  await prisma.conversation.deleteMany();

  await prisma.mention.deleteMany();

  // ✅ join tables (important!)
  await prisma.postHashtag.deleteMany();
  await prisma.primerHashtag.deleteMany();
  await prisma.propositionHashtag.deleteMany();

  await prisma.hashtag.deleteMany();

  await prisma.bookmark.deleteMany();
  await prisma.share.deleteMany();
  await prisma.nay.deleteMany();
  await prisma.yay.deleteMany();

  await prisma.comment.deleteMany();

  await prisma.propositionResult.deleteMany();
  await prisma.vote.deleteMany();
  await prisma.voteOption.deleteMany();
  await prisma.proposition.deleteMany();

  await prisma.primer.deleteMany();
  await prisma.post.deleteMany();

  await prisma.block.deleteMany();
  await prisma.follow.deleteMany();
  await prisma.associate.deleteMany();

  await prisma.refreshToken.deleteMany();
  await prisma.session.deleteMany();
  await prisma.user.deleteMany();

  // Optional: reset counter doc
  await prisma.propositionCounter.deleteMany();

  console.log("✅ Cleaned existing data");

  // -----------------------------
  // Create users
  // -----------------------------
  const hashedPassword = await bcrypt.hash("Password123!", 12);

  const users = await Promise.all([
    prisma.user.create({
      data: {
        email: "mario@thevote.app",
        username: "mariojones",
        displayName: "Mario Jones",
        password: hashedPassword,
        bio: "Creator of The Vote. Passionate about democracy and civic engagement.",
        avatar: "/users/mj.png",
        isVerified: true,
      },
    }),
    prisma.user.create({
      data: {
        email: "ghada@thevote.app",
        username: "ghadaali",
        displayName: "Ghada Ali",
        password: hashedPassword,
        bio: "Political analyst and social commentator.",
        avatar: "/users/Ghada_Ali.png",
        isVerified: true,
      },
    }),
    prisma.user.create({
      data: {
        email: "danny@thevote.app",
        username: "dannysoto",
        displayName: "Danny Soto",
        password: hashedPassword,
        bio: "Tech enthusiast. Interested in automation and its effects on society.",
        avatar: "/users/Danny_Soto.png",
      },
    }),
    prisma.user.create({
      data: {
        email: "tasha@thevote.app",
        username: "tashasanders",
        displayName: "Tasha Sanders",
        password: hashedPassword,
        bio: "Community organizer and advocate.",
        avatar: "/users/Tasha_Sanders.png",
      },
    }),
    prisma.user.create({
      data: {
        email: "eric@thevote.app",
        username: "ericross",
        displayName: "Eric Ross",
        password: hashedPassword,
        bio: "Movie buff and pop culture enthusiast.",
        avatar: "/users/Eric_Ross.png",
      },
    }),
    prisma.user.create({
      data: {
        email: "tanya@thevote.app",
        username: "tanyajeffries",
        displayName: "Tanya Jeffries",
        password: hashedPassword,
        bio: "Local politics watcher. Seattle native.",
        avatar: "/users/Tanya_Jeffries.png",
      },
    }),
    prisma.user.create({
      data: {
        email: "amel@thevote.app",
        username: "amelfisher",
        displayName: "Amel Fisher",
        password: hashedPassword,
        bio: "Traveler and cultural observer.",
        avatar: "/users/Amel_Fisher.png",
      },
    }),
  ]);

  console.log(`✅ Created ${users.length} users`);

  // -----------------------------
  // Create follows + associates
  // -----------------------------
  await prisma.follow.createMany({
    data: [
      { followerId: users[0].id, followingId: users[1].id },
      { followerId: users[0].id, followingId: users[2].id },
      { followerId: users[1].id, followingId: users[0].id },
      { followerId: users[2].id, followingId: users[0].id },
      { followerId: users[3].id, followingId: users[1].id },
      { followerId: users[4].id, followingId: users[0].id },
    ],
  });

  await prisma.associate.createMany({
    data: [
      { initiatorId: users[0].id, receiverId: users[1].id, status: "ACCEPTED" },
      { initiatorId: users[1].id, receiverId: users[3].id, status: "ACCEPTED" },
      { initiatorId: users[2].id, receiverId: users[0].id, status: "PENDING" },
    ],
  });

  console.log("✅ Created social relationships");

  // -----------------------------
  // Create hashtags
  // -----------------------------
  const hashtags = await Promise.all([
    prisma.hashtag.create({ data: { tag: "censorship", usageCount: 5 } }),
    prisma.hashtag.create({ data: { tag: "automation", usageCount: 4 } }),
    prisma.hashtag.create({ data: { tag: "politics", usageCount: 8 } }),
    prisma.hashtag.create({ data: { tag: "technology", usageCount: 6 } }),
    prisma.hashtag.create({ data: { tag: "democracy", usageCount: 3 } }),
  ]);

  function uniq(ids: string[]) {
  return Array.from(new Set(ids.filter(Boolean)));
}

async function attachPostHashtags(postId: string, hashtagIds: string[]) {
  const ids = uniq(hashtagIds);
  if (!ids.length) return;

  // No skipDuplicates on Mongo in your client types
  await prisma.postHashtag.createMany({
    data: ids.map((hid) => ({ postId, hashtagId: hid })),
  });
}

async function attachPrimerHashtags(primerId: string, hashtagIds: string[]) {
  const ids = uniq(hashtagIds);
  if (!ids.length) return;

  await prisma.primerHashtag.createMany({
    data: ids.map((hid) => ({ primerId, hashtagId: hid })),
  });
}

async function attachPropositionHashtags(propositionId: string, hashtagIds: string[]) {
  const ids = uniq(hashtagIds);
  if (!ids.length) return;

  await prisma.propositionHashtag.createMany({
    data: ids.map((hid) => ({ propositionId, hashtagId: hid })),
  });
}


  // -----------------------------
  // Create posts (NO hashtagIds on Post anymore)
  // -----------------------------
  const posts = await Promise.all([
    prisma.post.create({
      data: {
        authorId: users[3].id,
        content:
          "I agree with my friend Ghada's take on censorship. Tell me what you think in the comments! #censorship #politics",
        mediaUrls: ["/props/censorship.png"],
        mediaTypes: ["image/png"],
        visibility: "PUBLIC",
        viewCount: 1243,
      },
    }),
    prisma.post.create({
      data: {
        authorId: users[2].id,
        content:
          "If automation replaces 40% of current jobs, what should universal basic income look like? #automation #technology",
        mediaUrls: ["/props/automation.png"],
        mediaTypes: ["image/png"],
        visibility: "PUBLIC",
        viewCount: 251,
      },
    }),
    prisma.post.create({
      data: {
        authorId: users[5].id,
        content: "Is Seattle City Hall really doing all they can for the people? #politics",
        mediaUrls: ["/props/seattle-city-hall.jpg"],
        mediaTypes: ["image/jpeg"],
        visibility: "PUBLIC",
        viewCount: 560,
      },
    }),
  ]);

  // Attach hashtags via join table
  await attachPostHashtags(posts[0].id, [hashtags[0].id, hashtags[2].id]); // censorship, politics
  await attachPostHashtags(posts[1].id, [hashtags[1].id, hashtags[3].id]); // automation, technology
  await attachPostHashtags(posts[2].id, [hashtags[2].id]); // politics

  console.log(`✅ Created ${posts.length} posts + hashtag joins`);

  // -----------------------------
  // Create primers (NO hashtagIds on Primer anymore)
  // -----------------------------
  const primers = await Promise.all([
    prisma.primer.create({
      data: {
        authorId: users[1].id,
        title: "Censorship Benefits Analysis",
        content:
          "Who wins from censorship? Not the people. The only entities that benefit are those in power who wish to control the narrative. We need open discourse! #censorship #democracy",
        mediaUrls: ["/props/censorship.png"],
        mediaTypes: ["image/png"],
        category: "POLITICS",
        tags: ["censorship", "democracy", "free-speech"],
        visibility: "PUBLIC",
        viewCount: 1243,
      },
    }),
    prisma.primer.create({
      data: {
        authorId: users[0].id,
        title: "Government Redesign",
        content:
          "Should the US government be dismantled and redesigned by the people? A radical idea worth discussing. #politics #democracy",
        mediaUrls: ["/props/us-government.jpeg"],
        mediaTypes: ["image/jpeg"],
        category: "POLITICS",
        tags: ["government", "reform", "democracy"],
        visibility: "PUBLIC",
        viewCount: 402,
      },
    }),
    prisma.primer.create({
      data: {
        authorId: users[4].id,
        title: "The Matrix - Best Movie Ever?",
        content: "Is The Matrix the best movie of all time? Let's settle this debate once and for all!",
        mediaUrls: ["/props/matrix.jpg"],
        mediaTypes: ["image/jpeg"],
        category: "ENTERTAINMENT",
        tags: ["movies", "matrix", "scifi"],
        visibility: "PUBLIC",
        viewCount: 1345,
      },
    }),
  ]);

  await attachPrimerHashtags(primers[0].id, [hashtags[0].id, hashtags[4].id]); // censorship, democracy
  await attachPrimerHashtags(primers[1].id, [hashtags[2].id, hashtags[4].id]); // politics, democracy
  // primers[2] none

  console.log(`✅ Created ${primers.length} primers + hashtag joins`);

  // -----------------------------
  // Create propositions (must have propositionCode + primerId unique)
  // We'll create 2 dedicated primers to back the 2 propositions.
  // -----------------------------
  const propPrimer1 = await prisma.primer.create({
    data: {
      authorId: users[2].id,
      title: "Automation and Unemployment — Primer",
      content: "Primer content backing proposition: Automation and Unemployment.",
      mediaUrls: ["/props/automation.png"],
      mediaTypes: ["image/png"],
      category: "TECHNOLOGY",
      tags: ["automation", "jobs", "economy"],
      visibility: "PUBLIC",
      viewCount: 333,
    },
  });

  const propPrimer2 = await prisma.primer.create({
    data: {
      authorId: users[1].id,
      title: "Public Benefit of Censorship — Primer",
      content: "Primer content backing proposition: Public Benefit of Censorship.",
      mediaUrls: ["/props/censorship.png"],
      mediaTypes: ["image/png"],
      category: "POLITICS",
      tags: ["censorship", "free-speech", "society"],
      visibility: "PUBLIC",
      viewCount: 444,
    },
  });

  // Attach hashtags to these primers too (optional but consistent)
  await attachPrimerHashtags(propPrimer1.id, [hashtags[1].id, hashtags[3].id]); // automation, technology
  await attachPrimerHashtags(propPrimer2.id, [hashtags[0].id, hashtags[2].id]); // censorship, politics

  // Proposition dates
  const votingEndsAt = new Date();
  votingEndsAt.setDate(votingEndsAt.getDate() + 14);

  const closedDate = new Date();
  closedDate.setDate(closedDate.getDate() - 1);

  // Seed counter so codes look nice & predictable
  await prisma.propositionCounter.upsert({
    where: { id: "proposition-counter" },
    update: { lastNumber: 2 },
    create: { id: "proposition-counter", lastNumber: 2 },
  });

  const proposition1 = await prisma.proposition.create({
    data: {
      propositionCode: "AP#0000001",
      authorId: users[2].id,
      primerId: propPrimer1.id,
      title: "Automation and Unemployment",
      content: "Is automation ultimately creating mass unemployment? Share your thoughts.",
      mediaUrls: ["/props/automation.png"],
      mediaTypes: ["image/png"],
      category: "TECHNOLOGY",
      tags: ["automation", "jobs", "economy"],
      visibility: "PUBLIC",
      viewCount: 1243,
      status: "VOTING",
      votingEndsAt,
      options: {
        create: [
          { text: "Yes", order: 0 },
          { text: "No", order: 1 },
          { text: "Unsure", order: 2 },
        ],
      },
    },
    include: { options: true },
  });

  await attachPropositionHashtags(proposition1.id, [hashtags[1].id, hashtags[3].id]); // automation, technology

  const proposition2 = await prisma.proposition.create({
    data: {
      propositionCode: "AP#0000002",
      authorId: users[1].id,
      primerId: propPrimer2.id,
      title: "Public Benefit of Censorship",
      content: "Does the general public benefit from censorship? Vote now!",
      mediaUrls: ["/props/censorship.png"],
      mediaTypes: ["image/png"],
      category: "POLITICS",
      tags: ["censorship", "free-speech", "society"],
      visibility: "PUBLIC",
      viewCount: 2000,
      status: "CLOSED",
      votingEndsAt: closedDate,
      options: {
        create: [
          { text: "Yes", order: 0 },
          { text: "No", order: 1 },
          { text: "Unsure", order: 2 },
        ],
      },
    },
    include: { options: true },
  });

  await attachPropositionHashtags(proposition2.id, [hashtags[0].id]); // censorship

  console.log("✅ Created 2 propositions with vote options + hashtag joins");

  // -----------------------------
  // Create yays
  // -----------------------------
  await prisma.yay.createMany({
    data: [
      { userId: users[0].id, postId: posts[0].id },
      { userId: users[1].id, postId: posts[0].id },
      { userId: users[2].id, postId: posts[0].id },
      { userId: users[0].id, postId: posts[1].id },
      { userId: users[3].id, postId: posts[1].id },

      { userId: users[0].id, primerId: primers[0].id },
      { userId: users[2].id, primerId: primers[0].id },
      { userId: users[3].id, primerId: primers[0].id },
      { userId: users[4].id, primerId: primers[0].id },
      { userId: users[0].id, primerId: primers[2].id },
      { userId: users[1].id, primerId: primers[2].id },
    ],
  });

  console.log("✅ Created yays");

  // -----------------------------
  // Create comments
  // -----------------------------
  await prisma.comment.createMany({
    data: [
      {
        authorId: users[0].id,
        postId: posts[0].id,
        content: "Great point! Censorship rarely benefits the common people.",
        mediaUrls: [],
        
      },
      {
        authorId: users[2].id,
        postId: posts[0].id,
        content: "I think context matters here. Some forms of content moderation might be necessary.",
        mediaUrls: [],
        
      },
      {
        authorId: users[1].id,
        primerId: primers[0].id,
        content: "This is exactly what needs to be discussed more openly.",
        mediaUrls: [],
      
      },
    ],
  });

  console.log("✅ Created comments");

  // -----------------------------
  // Create votes (need option IDs)
  // -----------------------------
  // Use the created nested options from includes
  await prisma.vote.createMany({
    data: [
      { userId: users[0].id, propositionId: proposition1.id, optionId: proposition1.options[0].id },
      { userId: users[1].id, propositionId: proposition1.id, optionId: proposition1.options[1].id },
      { userId: users[2].id, propositionId: proposition1.id, optionId: proposition1.options[0].id },
    ],
  });

  console.log("✅ Created votes");

  // -----------------------------
  // Create result for closed proposition
  // -----------------------------
  await prisma.propositionResult.create({
    data: {
      propositionId: proposition2.id,
      totalVotes: 500,
      winningOption: "No",
      resultsJson: {
        options: [
          { text: "Yes", votes: 90, percentage: 18 },
          { text: "No", votes: 340, percentage: 68 },
          { text: "Unsure", votes: 70, percentage: 14 },
        ],
      },
    },
  });

  console.log("✅ Created proposition result");

  // -----------------------------
  // Create a conversation + memos
  // -----------------------------
  const conversation = await prisma.conversation.create({
    data: {
      initiatorId: users[0].id,
      receiverId: users[1].id,
    },
  });

  await prisma.memo.createMany({
    data: [
      {
        senderId: users[0].id,
        conversationId: conversation.id,
        content: "Hey Ghada! Loved your primer on censorship.",
        mediaUrls: [],
        mediaTypes: [],
        memoType: "TEXT",
        readBy: [users[0].id, users[1].id],
        deliveredTo: [users[0].id, users[1].id],
      },
      {
        senderId: users[1].id,
        conversationId: conversation.id,
        content: "Thanks Mario! I think it's an important topic we need to discuss.",
        mediaUrls: [],
        mediaTypes: [],
        memoType: "TEXT",
        readBy: [users[1].id],
        deliveredTo: [users[0].id, users[1].id],
      },
    ],
  });

  console.log("✅ Created conversation with memos");

  console.log("\n🎉 Database seeding completed successfully!");
  console.log("\n📋 Test Accounts:");
  console.log("   Email: mario@thevote.app");
  console.log("   Password: Password123!");
  console.log("\n   (All users share the same password)");
}

main()
  .catch((e) => {
    console.error("Error seeding database:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
