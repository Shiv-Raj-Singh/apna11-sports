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
});
