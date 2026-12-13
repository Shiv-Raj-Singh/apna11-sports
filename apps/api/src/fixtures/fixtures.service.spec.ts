import { describe, expect, it } from "vitest";
import { FixturesService, publicMatch } from "./fixtures.service";
import { PermissionService } from "../auth/permissions";
import { AuditService } from "../audit/audit.service";
import { prismaMock, type PrismaMock } from "../test/prisma-mock";
import type { PrismaService } from "../prisma/prisma.service";

async function expectValidation(p: Promise<unknown>, pattern: RegExp) {
  try {
    await p;
  } catch (e) {
    const d = e as { code?: string; details?: { fields?: string[] } };
    expect(d.code).toBe("VALIDATION_FAILED");
    expect((d.details?.fields ?? []).join(" ")).toMatch(pattern);
    return;
  }
  throw new Error("expected rejection");
}

function setup(db: PrismaMock) {
  const perms = new PermissionService(db as unknown as PrismaService);
  const audit = new AuditService(db as unknown as PrismaService);
  return new FixturesService(db as unknown as PrismaService, perms, audit);
}

async function seed(db: PrismaMock, nTeams = 4) {
  await db.tournament.create({ data: { id: "t1", rulesProfileId: "rp1", status: "scheduled" } });
  await db.rulesProfile.create({ data: { id: "rp1" } });
  await db.roleGrant.create({
    data: { userId: "admin", role: "tournamentAdmin", scopeType: "tournament", scopeId: "t1" },
  });
  for (let i = 1; i <= nTeams; i++) {
    await db.team.create({ data: { id: `tm${i}`, tournamentId: "t1", name: `Team${i}`, status: "approved" } });
  }
  await db.team.create({ data: { id: "tmPend", tournamentId: "t1", name: "Pend", status: "pending" } });
}

describe("FixturesService (FIXTURE-002/003/005/007)", () => {
  it("generates RR from APPROVED teams only; drafts invisible publicly until publish", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    const { fixtures } = await svc.generate("admin", "t1", { format: "round_robin" });
    expect(fixtures).toHaveLength(6); // C(4,2)
    const teamIds = new Set(fixtures.flatMap((f) => [f.teamAId, f.teamBId]));
    expect(teamIds.has("tmPend")).toBe(false);
    expect(await svc.listPublic("t1")).toHaveLength(0); // drafts hidden
    await svc.publish("admin", "t1");
    const pub = await svc.listPublic("t1");
    expect(pub).toHaveLength(6);
    expect(db.auditEvent.rows.map((r) => r.action)).toEqual(
      expect.arrayContaining(["fixtures.generated", "fixtures.published"]),
    );
  });

  it("PUBLIC-005/FIXTURE-004: published fixture without start time is publicly visible", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    await svc.generate("admin", "t1", { format: "round_robin" }); // no startDate -> unscheduled
    await svc.publish("admin", "t1");
    const pub = await svc.listPublic("t1");
    expect(pub).toHaveLength(6);
    expect(pub.every((m) => m.startsAt === null && m.published)).toBe(true);
  });

  it("knockout: TBD slots carry W:/L: sources resolved to real match ids", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    const { fixtures } = await svc.generate("admin", "t1", { format: "knockout" });
    expect(fixtures).toHaveLength(3);
    const final = fixtures.find((f) => f.stage === "final")!;
    expect(final.teamAId).toBeNull();
    expect(final.teamASource).toMatch(/^W:match-/);
  });

  it("propagateResult fills winner slots (FIXTURE-007)", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    const { fixtures } = await svc.generate("admin", "t1", { format: "knockout" });
    const semi1 = fixtures[0]!;
    await svc.propagateResult(semi1.id, "tm1", "tm4");
    const final = db.match.rows.find((m) => m.stage === "final")!;
    expect([final.teamAId, final.teamBId]).toContain("tm1");
  });

  it("editFixture reschedules with reason; locked after deliveries exist", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    const { fixtures } = await svc.generate("admin", "t1", { format: "round_robin" });
    const m = fixtures[0]!;
    const out = await svc.editFixture("admin", m.id, {
      startsAt: "2026-12-25T10:00:00Z",
      reason: "rain expected",
    });
    expect(out.startsAt!.toISOString()).toBe("2026-12-25T10:00:00.000Z");
    expect(db.matchEvent.rows.at(-1)!.type).toBe("reschedule");
    expect((db.matchEvent.rows.at(-1)!.payload as { reason: string }).reason).toBe("rain expected");
    await db.delivery.create({ data: { matchId: m.id, seq: 1 } });
    await expect(svc.editFixture("admin", m.id, { venueId: "v9" })).rejects.toThrow();
  });

  it("regeneration refuses when a draft match has progress (P2003 guard)", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    await svc.generate("admin", "t1", { format: "round_robin" });
    const m = db.match.rows[0]!;
    await db.playingXi.create({ data: { matchId: m.id as string, teamId: "tm1", playerId: "p1" } });
    await expectValidation(svc.generate("admin", "t1", { format: "knockout" }), /match progress/i);
  });

  it("regeneration replaces drafts but keeps published fixtures", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    await svc.generate("admin", "t1", { format: "round_robin" });
    await svc.publish("admin", "t1");
    await svc.generate("admin", "t1", { format: "knockout" });
    const drafts = db.match.rows.filter((m) => m.publishedAt === null);
    const published = db.match.rows.filter((m) => m.publishedAt !== null);
    expect(drafts).toHaveLength(3); // knockout drafts
    expect(published).toHaveLength(6); // old RR untouched
  });

  it("publicMatch hides TBD slots but exposes source refs", () => {
    const view = publicMatch({
      id: "m1", tournamentId: "t1", stage: "final", round: 2, stageLabel: "Final",
      startsAt: null, status: "scheduled", publishedAt: null, teamASource: "W:m0", teamBSource: "W:m1",
      teamA: null, teamB: null, venue: null, result: null,
    });
    expect(view.teamA).toEqual({ tbd: true, source: "W:m0" });
    expect(view.teamB).toEqual({ tbd: true, source: "W:m1" });
  });
});
