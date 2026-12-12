import { describe, expect, it } from "vitest";
import { MatchLifecycleService } from "./match-lifecycle.service";
import { ScoringService } from "./scoring.service";
import { RealtimeService } from "../realtime/realtime.service";
import { FixturesService } from "../fixtures/fixtures.service";
import { PermissionService } from "../auth/permissions";
import { AuditService } from "../audit/audit.service";
import { StatsService } from "../stats/stats.service";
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

function rtStub() {
  return {
    matchUpdate: () => {},
    tournamentUpdate: () => {},
    hasListeners: () => false,
  } as unknown as RealtimeService;
}

function setup(db: PrismaMock) {
  const perms = new PermissionService(db as unknown as PrismaService);
  const audit = new AuditService(db as unknown as PrismaService);
  const prisma = db as unknown as PrismaService;
  const fixtures = new FixturesService(prisma, perms, audit);
  const scoring = new ScoringService(prisma, perms, audit, rtStub());
  const stats = new StatsService(prisma, scoring);
  return new MatchLifecycleService(prisma, perms, audit, fixtures, scoring, stats);
}

async function seed(db: PrismaMock) {
  await db.tournament.create({ data: { id: "t1" } });
  await db.roleGrant.create({
    data: { userId: "admin", role: "tournamentAdmin", scopeType: "tournament", scopeId: "t1" },
  });
  await db.roleGrant.create({
    data: { userId: "scorer1", role: "scorer", scopeType: "match", scopeId: "m1" },
  });
  await db.team.create({ data: { id: "tmA" } });
  await db.team.create({ data: { id: "tmB" } });
  await db.match.create({
    data: { id: "m1", tournamentId: "t1", teamAId: "tmA", teamBId: "tmB", status: "scheduled", rulesProfileId: "rp1" },
  });
}

describe("MatchLifecycleService (MATCH-001/003/004/006/007)", () => {
  it("toss -> start requires both XIs -> live; scorer authorized", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    await svc.recordToss("scorer1", "m1", "tmA", "bat");
    expect(db.match.rows[0]!.status).toBe("toss");
    await expectValidation(svc.start("scorer1", "m1"), /playing XI/i);
    for (const [team, p] of [["tmA", "p1"], ["tmB", "p2"]] as const) {
      await db.playingXi.create({ data: { matchId: "m1", teamId: team, playerId: p } });
    }
    await svc.start("scorer1", "m1");
    expect(db.match.rows[0]!.status).toBe("live");
    expect(db.matchEvent.rows.map((e) => e.type)).toEqual(["toss", "status_change"]);
  });

  it("unauthorized actor cannot record toss or start", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    await expect(svc.recordToss("rando", "m1", "tmA", "bat")).rejects.toThrow();
    await expect(svc.start("rando", "m1")).rejects.toThrow();
  });

  it("interruption open/close state machine (MATCH-004)", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    await db.match.update({ where: { id: "m1" }, data: { status: "live" } });
    await svc.interruption("scorer1", "m1", "start", "rain");
    await expectValidation(svc.interruption("scorer1", "m1", "start", "rain again"), /already open/i);
    await svc.interruption("scorer1", "m1", "end", "cleared");
    await expectValidation(svc.interruption("scorer1", "m1", "end", "again"), /no open/i);
    await svc.interruption("scorer1", "m1", "start", "second rain"); // re-openable
    expect(db.matchEvent.rows.filter((e) => e.type === "interruption")).toHaveLength(3);
  });

  it("result approve -> resultApproved + knockout propagation (MATCH-007/FIXTURE-007)", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    await db.match.update({ where: { id: "m1" }, data: { status: "completed" } });
    await db.match.create({
      data: { id: "mF", tournamentId: "t1", status: "scheduled", teamASource: "W:m1", teamBSource: "L:m1", rulesProfileId: "rp1" },
    });
    await svc.computeResult("scorer1", "m1");
    await expect(svc.approveResult("scorer1", "m1", "tmA")).rejects.toThrow(); // scorer lacks result:approve
    const { propagated } = await svc.approveResult("admin", "m1", "tmA", "won by 12 runs");
    expect(propagated).toBe(1);
    const final = db.match.rows.find((m) => m.id === "mF")!;
    expect(final.teamAId).toBe("tmA");
    expect(final.teamBId).toBe("tmB");
    expect(db.match.rows.find((m) => m.id === "m1")!.status).toBe("resultApproved");
  });

  it("reopen approved match is audited admin action (MATCH-007)", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    await db.match.update({ where: { id: "m1" }, data: { status: "completed" } });
    await svc.computeResult("admin", "m1");
    await svc.approveResult("admin", "m1", "tmA");
    await svc.reopen("admin", "m1", "wrong margin recorded");
    expect(db.match.rows.find((m) => m.id === "m1")!.status).toBe("live");
    expect(db.auditEvent.rows.at(-1)!.action).toBe("match.reopened");
  });

  it("approve with non-participant winner rejected; draft match 404s publicly", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    await db.match.update({ where: { id: "m1" }, data: { status: "completed" } });
    await svc.computeResult("admin", "m1");
    await expect(svc.approveResult("admin", "m1", "stranger-team")).rejects.toThrow();
    await expect(svc.getPublic("m1")).rejects.toThrow(); // unpublished draft invisible (FIXTURE-002)
    await db.match.update({ where: { id: "m1" }, data: { publishedAt: new Date() } });
    const pub = await svc.getPublic("m1");
    expect(pub.id).toBe("m1");
  });

  it("illegal transitions rejected (MATCH-003)", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    await expectValidation(svc.transition("scorer1", "m1", "completed"), /cannot move/i);
    await expectValidation(svc.transition("scorer1", "m1", "live"), /cannot move|toss/i);
  });

  it("POTM: organizer sets an XI player, audited; non-XI rejected (STAT-008)", async () => {
    const db = prismaMock();
    await seed(db);
    const svc = setup(db);
    await db.match.update({ where: { id: "m1" }, data: { status: "completed" } });
    await svc.computeResult("admin", "m1");
    await expectValidation(svc.setPlayerOfMatch("admin", "m1", "p1"), /player must be in the match XI/i);
    await db.playingXi.create({ data: { matchId: "m1", teamId: "tmA", playerId: "p1" } });
    await svc.setPlayerOfMatch("admin", "m1", "p1");
    expect(db.matchResult.rows[0]!.playerOfMatchId).toBe("p1");
    expect(db.auditEvent.rows.at(-1)!.action).toBe("match.potm_set");
    await expect(svc.setPlayerOfMatch("scorer1", "m1", "p1")).rejects.toThrow(); // no result:approve
  });
});
