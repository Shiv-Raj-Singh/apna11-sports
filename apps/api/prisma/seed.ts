/**
 * Epic 0 seed — the minimum a fresh dev DB needs.
 * One default tennis-ball rules profile (D-013) + one dev organizer.
 * Idempotent: safe to re-run (upserts on stable ids).
 */
import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcryptjs";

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

  /**
   * ADMIN bootstrap — PO's superAdmin account. Set ADMIN_PHONE / ADMIN_EMAIL /
   * ADMIN_PASSWORD env before `pnpm seed`; the password should be rotated on
   * first sign-in (mustChangePassword is on).
   */
  const adminPhone = process.env.ADMIN_PHONE;
  if (adminPhone) {
    const phone = adminPhone.startsWith("+") ? adminPhone : `+91${adminPhone.replace(/\D/g, "")}`;
    const email = process.env.ADMIN_EMAIL?.toLowerCase().trim() || null;
    const password = process.env.ADMIN_PASSWORD;
    const admin = await prisma.user.upsert({
      where: { phone },
      update: {
        ...(email ? { email } : {}),
        ...(password
          ? { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true }
          : {}),
      },
      create: {
        phone,
        email,
        name: process.env.ADMIN_NAME ?? "Admin",
        status: "active",
        phoneVerifiedAt: new Date(),
        canCreateTournament: true,
        mustChangePassword: true,
        passwordHash: password ? await bcrypt.hash(password, 10) : null,
      },
    });
    const grant = await prisma.roleGrant.findFirst({
      where: { userId: admin.id, role: "superAdmin", scopeType: "global" },
    });
    if (!grant) {
      await prisma.roleGrant.create({
        data: { userId: admin.id, role: "superAdmin", scopeType: "global", scopeId: "global" },
      });
    }
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
