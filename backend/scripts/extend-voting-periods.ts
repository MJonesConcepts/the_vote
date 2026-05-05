/**
 * One-time migration: extend active proposition voting periods from 14 days to 42 days (6 weeks).
 *
 * Updates all propositions where:
 *   - status = 'VOTING' (currently active)
 *   - votingEndsAt is in the future (hasn't closed yet)
 *
 * New votingEndsAt = createdAt + 42 days
 *
 * Run with: npx tsx scripts/extend-voting-periods.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const now = new Date();

  // Preview: find propositions that will be updated
  const active = await prisma.proposition.findMany({
    where: {
      status: 'VOTING',
      votingEndsAt: { gt: now },
    },
    select: {
      id: true,
      title: true,
      createdAt: true,
      votingEndsAt: true,
    },
    orderBy: { createdAt: 'asc' },
  });

  if (active.length === 0) {
    console.log('No active propositions found. Nothing to update.');
    return;
  }

  console.log(`Found ${active.length} active proposition(s) to update:\n`);

  for (const p of active) {
    const newEnd = new Date(p.createdAt);
    newEnd.setDate(newEnd.getDate() + 42);
    console.log(
      `  [${p.id}] "${p.title ?? '(no title)'}"\n` +
      `    Old end: ${p.votingEndsAt?.toISOString() ?? 'none'}\n` +
      `    New end: ${newEnd.toISOString()}\n`
    );
  }

  // Apply the update
  let updated = 0;
  for (const p of active) {
    const newEnd = new Date(p.createdAt);
    newEnd.setDate(newEnd.getDate() + 42);
    await prisma.proposition.update({
      where: { id: p.id },
      data: { votingEndsAt: newEnd },
    });
    updated++;
  }

  console.log(`\n✅ Updated ${updated} proposition(s) to 42-day voting period.`);
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
