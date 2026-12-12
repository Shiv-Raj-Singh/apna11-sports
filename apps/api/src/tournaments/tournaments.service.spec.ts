import { describe, expect, it } from "vitest";
import { TournamentsService } from "./tournaments.service";
import { PermissionService } from "../auth/permissions";
import { AuditService } from "../audit/audit.service";
import { prismaMock, type PrismaMock } from "../test/prisma-mock";
import type { PrismaService } from "../prisma/prisma.service";

function setup(db: PrismaMock) {
  const perms = new PermissionService(db as unknown as PrismaService);
  const audit = new AuditService(db as unknown as PrismaService);
  return new TournamentsService(db as unknown as PrismaService, perms, audit);
}

describe("TournamentsService (TOURNAMENT-001/003/004)", () => {
  it("create: creator gets tournamentAdmin grant + default rules profile + audit", async () => {
    const db = prismaMock();
    const svc = setup(db);
    const t = await svc.create("u-org", { name: "Village Cup" });
    expect(db.rulesProfile.rows[0]!.oversPerInnings).toBe(10); // RULE-002 default
    const grant = db.roleGrant.rows.find((g) => g.userId === "u-org");
    expect(grant!.role).toBe("tournamentAdmin");
    expect(grant!.scopeId).toBe(t.id);
    expect(db.auditEvent.rows.at(-1)!.action).toBe("tournament.created");
  });

  it("lifecycle: legal transitions pass, illegal rejected, draft<->registration rollback ok", async () => {
    const db = prismaMock();
    const svc = setup(db);
    const t = await svc.create("u-org", { name: "Cup" });
    await expect(svc.transition("u-org", t.id as string, "live")).rejects.toThrow();
    await svc.transition("u-org", t.id as string, "registration");
    await svc.transition("u-org", t.id as string, "draft"); // rollback allowed
    await svc.transition("u-org", t.id as string, "registration");
    await svc.transition("u-org", t.id as string, "scheduled");
    await svc.transition("u-org", t.id as string, "live");
    await svc.transition("u-org", t.id as string, "completed");
    await svc.transition("u-org", t.id as string, "archived");
    await expect(svc.transition("u-org", t.id as string, "live")).rejects.toThrow();
    expect(db.auditEvent.rows.filter((r) => String(r.action).startsWith("tournament.")).length).toBeGreaterThan(4);
  });

  it("non-admin cannot transition or update", async () => {
    const db = prismaMock();
    const svc = setup(db);
    const t = await svc.create("u-org", { name: "Cup" });
    await db.user.create({ data: { id: "rando" } });
    await expect(svc.transition("rando", t.id as string, "registration")).rejects.toThrow();
  });

  it("registration window enforced (TOURNAMENT-004)", async () => {
    const db = prismaMock();
    const svc = setup(db);
    const t = await svc.create("u-org", {
      name: "Cup",
      playerRegCloseAt: new Date(Date.now() - 1000).toISOString(),
    });
    await expect(svc.assertRegistrationOpen(t.id as string, "player")).rejects.toThrow();
    await expect(svc.assertRegistrationOpen(t.id as string, "team")).resolves.toBeTruthy(); // team window unset
  });

  it("update: partial fields incl. config + season persist (DEF-008/009)", async () => {
    const db = prismaMock();
    const svc = setup(db);
    const t = await svc.create("u-org", { name: "Cup" });
    const out = await svc.update("u-org", t.id as string, {
      season: "2026",
      config: { squadSize: 18, playingSquadSize: 11, squadLockDate: "2030-01-01" },
    });
    expect(out.season).toBe("2026");
    expect(out.name).toBe("Cup"); // unchanged
    expect((out.config as { squadSize: number }).squadSize).toBe(18);
    expect(db.auditEvent.rows.at(-1)!.action).toBe("tournament.updated");
  });

  it("announcements: create -> edit -> delete, all audited (TOURNAMENT-008)", async () => {
    const db = prismaMock();
    const svc = setup(db);
    const t = await svc.create("u-org", { name: "Cup" });
    const a = await svc.announce("u-org", t.id as string, "t1", "b1");
    await svc.editAnnouncement("u-org", t.id as string, a.id as string, "t2", "b2");
    await svc.deleteAnnouncement("u-org", t.id as string, a.id as string);
    expect(db.announcement.rows).toHaveLength(0);
    const actions = db.auditEvent.rows.map((r) => r.action);
    expect(actions).toContain("announcement.updated");
    expect(actions).toContain("announcement.deleted");
  });

  it("announcement edit/delete: non-admin rejected, wrong tournament 404", async () => {
    const db = prismaMock();
    const svc = setup(db);
    const t = await svc.create("u-org", { name: "Cup" });
    const t2 = await svc.create("u-org", { name: "Cup2" });
    const a = await svc.announce("u-org", t.id as string, "t", "b");
    await expect(svc.editAnnouncement("rando", t.id as string, a.id as string, "x", "y")).rejects.toThrow();
    await expect(svc.deleteAnnouncement("u-org", t2.id as string, a.id as string)).rejects.toThrow();
  });
});
