import { describe, expect, it, vi } from "vitest";
import { ScorerAssignmentService } from "./scorer-assignment.service";
import { PermissionService } from "../auth/permissions";
import { AuditService } from "../audit/audit.service";
import { prismaMock, type PrismaMock } from "../test/prisma-mock";
import type { PrismaService } from "../prisma/prisma.service";

function setup(db: PrismaMock) {
  const perms = new PermissionService(db as unknown as PrismaService);
  const audit = new AuditService(db as unknown as PrismaService);
  const spy = vi.spyOn(audit, "record");
  const svc = new ScorerAssignmentService(db as unknown as PrismaService, perms, audit);
  return { svc, auditSpy: spy };
}

async function seed(db: PrismaMock) {
  await db.match.create({ data: { id: "m1", tournamentId: "t1", activeScorerId: null } });
  await db.user.create({ data: { id: "admin-1" } });
  await db.user.create({ data: { id: "scorer-a" } });
  await db.user.create({ data: { id: "scorer-b" } });
  await db.roleGrant.create({
    data: { userId: "admin-1", role: "tournamentAdmin", scopeType: "tournament", scopeId: "t1" },
  });
}

describe("ScorerAssignmentService (AUTH-014)", () => {
  it("assigns a scorer: grant created + match pointer + audit", async () => {
    const db = prismaMock();
    await seed(db);
    const { svc, auditSpy } = setup(db);
    const out = await svc.assign("m1", "scorer-a", "admin-1");
    expect(out.scorerId).toBe("scorer-a");
    expect(out.reassigned).toBe(false);
    expect(db.match.rows[0]!.activeScorerId).toBe("scorer-a");
    expect(db.roleGrant.rows.filter((r) => r.scopeId === "m1" && r.role === "scorer")).toHaveLength(1);
    expect(auditSpy).not.toHaveBeenCalled(); // audit writes inside tx, not via AuditService
    expect(db.auditEvent.rows[0]!.action).toBe("scorer.assigned");
  });

  it("reassignment revokes previous scorer's access in the same step (exactly one)", async () => {
    const db = prismaMock();
    await seed(db);
    const { svc } = setup(db);
    await svc.assign("m1", "scorer-a", "admin-1");
    const out = await svc.assign("m1", "scorer-b", "admin-1");
    expect(out.reassigned).toBe(true);
    expect(out.previousScorerId).toBe("scorer-a");
    const scorerGrants = db.roleGrant.rows.filter(
      (r) => r.scopeId === "m1" && r.role === "scorer",
    );
    expect(scorerGrants).toHaveLength(1);
    expect(scorerGrants[0]!.userId).toBe("scorer-b");
    expect(db.auditEvent.rows.at(-1)!.action).toBe("scorer.reassigned");
  });

  it("non-admin cannot assign", async () => {
    const db = prismaMock();
    await seed(db);
    await db.user.create({ data: { id: "random-user" } });
    const { svc } = setup(db);
    await expect(svc.assign("m1", "scorer-a", "random-user")).rejects.toThrow(/forbidden|insufficient|not allowed/i);
  });

  it("assertActiveScorer throws SCORER_SUPERSEDED for a superseded scorer", async () => {
    const db = prismaMock();
    await seed(db);
    const { svc } = setup(db);
    await svc.assign("m1", "scorer-a", "admin-1");
    await svc.assign("m1", "scorer-b", "admin-1");
    await expect(svc.assertActiveScorer("m1", "scorer-a")).rejects.toThrow(/SCORER_SUPERSEDED|no longer the active scorer/i);
    await expect(svc.assertActiveScorer("m1", "scorer-b")).resolves.toBeUndefined();
  });
});
