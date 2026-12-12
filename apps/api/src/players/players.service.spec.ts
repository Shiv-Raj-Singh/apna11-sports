import { describe, expect, it } from "vitest";
import { PlayersService, publicPlayer } from "./players.service";
import { PermissionService } from "../auth/permissions";
import { AuditService } from "../audit/audit.service";
import { prismaMock, type PrismaMock } from "../test/prisma-mock";
import type { PrismaService } from "../prisma/prisma.service";

function setup(db: PrismaMock) {
  const perms = new PermissionService(db as unknown as PrismaService);
  const audit = new AuditService(db as unknown as PrismaService);
  return new PlayersService(db as unknown as PrismaService, perms, audit);
}

async function seed(db: PrismaMock) {
  await db.user.create({ data: { id: "u1", name: "Ramesh" } });
  await db.playerProfile.create({ data: { id: "pp1", userId: "u1", village: "Rampur" } });
  await db.tournament.create({ data: { id: "t1" } });
  await db.roleGrant.create({
    data: { userId: "admin", role: "tournamentAdmin", scopeType: "tournament", scopeId: "t1" },
  });
}

describe("PlayersService (PLAYER-001/003/004/005/009)", () => {
  it("registration -> pending; approval queue -> approve -> audited", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    const reg = await svc.register("u1", "t1");
    expect(reg.status).toBe("pending");
    const queue = await svc.approvalQueue("admin", "t1");
    expect(queue).toHaveLength(1);
    const out = await svc.decide("admin", reg.id as string, true);
    expect(out.status).toBe("approved");
    expect(db.auditEvent.rows.at(-1)!.action).toBe("registration.approved");
  });

  it("rejects duplicate registration and window-closed registration", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    await svc.register("u1", "t1");
    await expect(svc.register("u1", "t1")).rejects.toThrow();
    await db.tournament.update({
      where: { id: "t1" },
      data: { playerRegCloseAt: new Date(Date.now() - 1000) },
    });
    await db.playerProfile.create({ data: { id: "pp2", userId: "u2" } });
    await expect(svc.register("u2", "t1")).rejects.toThrow();
  });

  it("non-admin cannot approve; rejection carries reason", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    const reg = await svc.register("u1", "t1");
    await expect(svc.decide("u1", reg.id as string, true)).rejects.toThrow();
    const out = await svc.decide("admin", reg.id as string, false, "over-age");
    expect(out.status).toBe("rejected");
    expect(out.reason).toBe("over-age"); // PLAYER-004: visible to player
  });

  it("availability flags on own registration (PLAYER-005)", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    const reg = await svc.register("u1", "t1");
    const out = await svc.setAvailability("u1", reg.id as string, "injured", "ankle");
    expect(out.availability).toBe("injured");
  });

  it("public serializer is a whitelist — no phone/dob/bio leak (PLAYER-009)", () => {
    const pub = publicPlayer({
      id: "pp1", village: "Rampur", battingStyle: "R", bowlingStyle: "R-pacer",
      category: "allrounder", photoUrl: null, user: { name: "Ramesh" },
    });
    expect(pub.name).toBe("Ramesh");
    expect("phone" in pub).toBe(false);
    expect("dob" in pub).toBe(false);
    expect("bio" in pub).toBe(false);
  });
});
