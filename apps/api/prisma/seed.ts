/**
 * Epic 0 seed — the minimum a fresh dev DB needs.
 * One default tennis-ball rules profile (D-013) + one dev organizer.
 * Idempotent: safe to re-run (upserts on stable ids).
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.rulesProfile.upsert({
    where: { id: "seed-rules-tennis-ball" },
    update: {},
    create: {
      id: "seed-rules-tennis-ball",
      name: "Tennis-ball default (D-013)",
      oversPerInnings: 10,
      ballsPerOver: 6,
      playersPerSide: 11,
      bowlerOverCap: 2,
      wideRuns: 1,
      wideRebowl: true,
      noBallRuns: 1,
      noBallRebowl: true,
      freeHit: true,
      lbwEnabled: false,
      lastManBatting: false,
    },
  });

  await prisma.user.upsert({
    where: { phone: "+910000000001" },
    update: {},
    create: { phone: "+910000000001", name: "Dev Organizer" },
  });
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
