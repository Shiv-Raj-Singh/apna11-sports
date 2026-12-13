import { describe, expect, it } from "vitest";
import { ScoringService, type DeliveryInput } from "./scoring.service";
import { RealtimeService } from "../realtime/realtime.service";
import { PermissionService } from "../auth/permissions";
import { AuditService } from "../audit/audit.service";
import { prismaMock, type PrismaMock } from "../test/prisma-mock";
import type { PrismaService } from "../prisma/prisma.service";

const PROFILE = {
  id: "rp1",
  name: "tennis",
  oversPerInnings: 10,
  ballsPerOver: 6,
  playersPerSide: 4, // tiny XI keeps tests short
  bowlerOverCap: 3,
  wideRuns: 1,
  wideRebowl: true,
  noBallRuns: 1,
  noBallRebowl: true,
  freeHit: true,
  freeHitDismissals: ["runOut", "stumped"],
  lbwEnabled: false,
  lastManBatting: false,
  boundaryFour: 4,
  boundarySix: 6,
  allRunOnly: false,
  crossOnWicket: false,
  noConsecutiveOvers: true,
  minOversForResult: 5,
  superOverEnabled: true,
  superOverOvers: 1,
  superOverWickets: 2,
};

const TEAM_A_PLAYERS = ["pa1", "pa2", "pa3", "pa4"];
const TEAM_B_PLAYERS = ["pb1", "pb2", "pb3", "pb4"];

function rtSpy() {
  const sent: { matchId: string; payload: { version: number } }[] = [];
  return {
    sent,
    svc: {
      matchUpdate: (matchId: string, payload: { version: number }) => sent.push({ matchId, payload }),
      tournamentUpdate: () => {},
      hasListeners: () => true,
    } as unknown as RealtimeService,
  };
}

function setup(db: PrismaMock) {
  const perms = new PermissionService(db as unknown as PrismaService);
  const audit = new AuditService(db as unknown as PrismaService);
  const prisma = db as unknown as PrismaService;
  const rt = rtSpy();
  return { svc: new ScoringService(prisma, perms, audit, rt.svc), rt };
}

async function seedLiveMatch(db: PrismaMock) {
  await db.rulesProfile.create({ data: PROFILE });
  await db.tournament.create({ data: { id: "t1" } });
  await db.team.create({ data: { id: "ta" } });
  await db.team.create({ data: { id: "tb" } });
  await db.user.create({ data: { id: "u-scorer", name: "Scorer Sam" } });
  await db.match.create({
    data: {
      id: "m1",
      tournamentId: "t1",
      teamAId: "ta",
      teamBId: "tb",
      status: "live",
      version: 2,
      activeScorerId: "u-scorer",
      rulesProfileId: "rp1",
      tossWinnerId: "ta",
      tossDecision: "bat",
      publishedAt: new Date(),
    },
  });
  for (const p of TEAM_A_PLAYERS) {
    await db.playingXi.create({ data: { matchId: "m1", teamId: "ta", playerId: p } });
    await db.playerProfile.create({ data: { id: p, userId: `u-${p}` } });
    await db.user.create({ data: { id: `u-${p}`, name: p.toUpperCase() } });
  }
  for (const p of TEAM_B_PLAYERS) {
    await db.playingXi.create({ data: { matchId: "m1", teamId: "tb", playerId: p } });
    await db.playerProfile.create({ data: { id: p, userId: `u-${p}` } });
    await db.user.create({ data: { id: `u-${p}`, name: p.toUpperCase() } });
  }
}

function ball(seq: number, over = 0, extra: Partial<DeliveryInput> = {}): DeliveryInput {
  // 1 run per ball -> strike rotates every ball; striker parity follows seq
  const striker = seq % 2 === 1 ? "pa1" : "pa2";
  return {
    idempotencyKey: `m1/1/${seq}/k`,
    expectedVersion: 2 + seq - 1,
    innings: 1,
    over,
    ball: seq,
    strikerId: striker,
    nonStrikerId: striker === "pa1" ? "pa2" : "pa1",
    bowlerId: "pb1",
    runsOffBat: 1,
    ...extra,
  };
}

describe("ScoringService.recordDelivery", () => {
  it("SCORE-001/003: records delivery, bumps version, broadcasts card", async () => {
    const db = prismaMock();
    const { svc, rt } = setup(db);
    await seedLiveMatch(db);
    const res = await svc.recordDelivery("u-scorer", "m1", ball(1));
    expect(res.replayed).toBe(false);
    expect(res.version).toBe(3);
    const match = await db.match.findUnique({ where: { id: "m1" } });
    expect(match!.version).toBe(3);
    const rows = await db.delivery.findMany({ where: { matchId: "m1" } });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.recordedBy).toBe("u-scorer");
    expect(rows[0]!.seq).toBe(1);
    expect(rt.sent).toHaveLength(1);
    expect(rt.sent[0]!.matchId).toBe("m1");
    expect(rt.sent[0]!.payload.version).toBe(3);
  });

  it("SCORE-002: retry with same key returns original, never duplicates", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedLiveMatch(db);
    const first = await svc.recordDelivery("u-scorer", "m1", ball(1));
    // client retries with a stale expectedVersion — idempotency wins
    const retry = await svc.recordDelivery("u-scorer", "m1", { ...ball(1), expectedVersion: 99 });
    expect(retry.replayed).toBe(true);
    expect(retry.delivery.id).toBe(first.delivery.id);
    const rows = await db.delivery.findMany({ where: { matchId: "m1" } });
    expect(rows).toHaveLength(1);
  });

  it("SCORE-004: stale expectedVersion -> VERSION_CONFLICT", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedLiveMatch(db);
    await expect(
      svc.recordDelivery("u-scorer", "m1", { ...ball(1), expectedVersion: 0 }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(await db.delivery.findMany({ where: { matchId: "m1" } })).toHaveLength(0);
  });

  it("SCORE-004: superseded scorer rejected with SCORER_SUPERSEDED", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedLiveMatch(db);
    await db.user.create({ data: { id: "u-old", name: "Old Scorer" } });
    await db.roleGrant.create({
      data: { userId: "u-old", role: "scorer", scopeType: "match", scopeId: "m1" },
    });
    await expect(svc.recordDelivery("u-old", "m1", ball(1))).rejects.toMatchObject({
      code: "SCORER_SUPERSEDED",
    });
  });

  it("SCORE-004: tournament admin may step in and score", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedLiveMatch(db);
    await db.user.create({ data: { id: "u-admin", name: "Admin" } });
    await db.roleGrant.create({
      data: { userId: "u-admin", role: "tournamentAdmin", scopeType: "tournament", scopeId: "t1" },
    });
    const res = await svc.recordDelivery("u-admin", "m1", ball(1));
    expect(res.replayed).toBe(false);
  });

  it("SCORE-001: engine rejects illegal sequence (wrong ball index)", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedLiveMatch(db);
    await svc.recordDelivery("u-scorer", "m1", ball(1));
    await expect(
      svc.recordDelivery("u-scorer", "m1", { ...ball(2), ball: 9 }),
    ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  });

  it("SCORE-003: non-live match refuses deliveries", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedLiveMatch(db);
    await db.match.update({ where: { id: "m1" }, data: { status: "completed" } });
    await expect(svc.recordDelivery("u-scorer", "m1", ball(1))).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
    });
  });
});

describe("ScoringService innings/match boundary", () => {
  const MINI = { ...PROFILE, id: "rp-mini", oversPerInnings: 1, ballsPerOver: 3, bowlerOverCap: 1 };

  async function seedMini(db: PrismaMock) {
    await db.rulesProfile.create({ data: MINI });
    await db.tournament.create({ data: { id: "tm" } });
    await db.match.create({
      data: {
        id: "mm", tournamentId: "tm", teamAId: "ma", teamBId: "mb",
        status: "live", version: 0, activeScorerId: "u-scorer",
        rulesProfileId: "rp-mini", tossWinnerId: "ma", tossDecision: "bat",
        publishedAt: new Date(),
      },
    });
    await db.user.create({ data: { id: "u-scorer", name: "Scorer" } });
    for (const p of ["ma1", "ma2", "ma3", "ma4"]) {
      await db.playingXi.create({ data: { matchId: "mm", teamId: "ma", playerId: p } });
    }
    for (const p of ["mb1", "mb2", "mb3", "mb4"]) {
      await db.playingXi.create({ data: { matchId: "mm", teamId: "mb", playerId: p } });
    }
  }

  const mb = (key: string, v: number, innings: number, ball: number, runs: number, striker: string, nonStriker: string, bowler: string): DeliveryInput => ({
    idempotencyKey: key, expectedVersion: v, innings, over: 0, ball,
    strikerId: striker, nonStrikerId: nonStriker, bowlerId: bowler, runsOffBat: runs,
  });

  it("SCORE-006: innings completion writes innings_break event + status", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedMini(db);
    await svc.recordDelivery("u-scorer", "mm", mb("k1", 0, 1, 1, 4, "ma1", "ma2", "mb1"));
    await svc.recordDelivery("u-scorer", "mm", mb("k2", 1, 1, 2, 1, "ma1", "ma2", "mb1"));
    await svc.recordDelivery("u-scorer", "mm", mb("k3", 2, 1, 3, 6, "ma2", "ma1", "mb1"));
    const m = await db.match.findUnique({ where: { id: "mm" } });
    expect(m!.status).toBe("inningsBreak");
    const ev = await db.matchEvent.findMany({ where: { matchId: "mm", type: "innings_break" } });
    expect(ev).toHaveLength(1);
  });

  it("MATCH-006: terminal state upserts a provisional result row", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedMini(db);
    for (const [k, v, i, b, r, s, n] of [
      ["a", 0, 1, 1, 4, "ma1", "ma2"], ["b", 1, 1, 2, 1, "ma1", "ma2"], ["c", 2, 1, 3, 6, "ma2", "ma1"],
      ["d", 3, 2, 1, 6, "mb1", "mb2"], ["e", 4, 2, 2, 4, "mb1", "mb2"], ["f", 5, 2, 3, 3, "mb1", "mb2"],
    ] as const) {
      await svc.recordDelivery("u-scorer", "mm", mb(k, v, i, b, r, s, n, i === 1 ? "mb1" : "ma1"));
    }
    const m = await db.match.findUnique({ where: { id: "mm" } });
    expect(m!.status).toBe("completed");
    const r = await db.matchResult.findUnique({ where: { matchId: "mm" } });
    expect(r!.status).toBe("provisional");
    expect(r!.winnerId).toBe("mb");
  });

  it("SCORE-010: undo on reopened match clears the provisional result", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedMini(db);
    for (const [k, v, i, b, r, s, n] of [
      ["a", 0, 1, 1, 4, "ma1", "ma2"], ["b", 1, 1, 2, 1, "ma1", "ma2"], ["c", 2, 1, 3, 6, "ma2", "ma1"],
      ["d", 3, 2, 1, 6, "mb1", "mb2"], ["e", 4, 2, 2, 4, "mb1", "mb2"], ["f", 5, 2, 3, 3, "mb1", "mb2"],
    ] as const) {
      await svc.recordDelivery("u-scorer", "mm", mb(k, v, i, b, r, s, n, i === 1 ? "mb1" : "ma1"));
    }
    // admin reopens -> live; scorer undoes the winning ball
    await db.match.update({ where: { id: "mm" }, data: { status: "live" } });
    const res = await svc.undo("u-scorer", "mm", 6);
    expect(res.card.phase).toBe("live");
    const r = await db.matchResult.findUnique({ where: { matchId: "mm" } });
    expect(r).toBeNull();
  });
});

describe("ScoringService.publicCard names", () => {
  it("dismissal text resolves fielder ids to whitelisted names; FoW carries the over", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedLiveMatch(db);
    await svc.recordDelivery("u-scorer", "m1", ball(1, 0, {
      runsOffBat: 4,
    }));
    await svc.recordDelivery("u-scorer", "m1", ball(2, 0, {
      strikerId: "pa1", nonStrikerId: "pa2", // 4 runs -> no rotation
      runsOffBat: 0,
      wicket: { kind: "caught", outPlayerId: "pa1", fielderIds: ["pb2"] },
    }));
    const m = await db.match.findUnique({ where: { id: "m1" }, include: { rulesProfile: true } });
    const card = await svc.publicCard(m as never);
    const inn = card.innings[0]!;
    const out = inn.batsmen.find((b) => b.playerId === "pa1");
    expect(out?.dismissalText).toBe("c PB2");
    expect(inn.fallOfWickets[0]).toMatchObject({ playerId: "pa1", over: "1.2" });
  });
});

describe("ScoringService.undo", () => {
  it("SCORE-009: reversal voids latest delivery; replay equals prior state", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedLiveMatch(db);
    await svc.recordDelivery("u-scorer", "m1", ball(1, 0, { runsOffBat: 4 }));
    const res = await svc.undo("u-scorer", "m1", 3);
    const rows = await db.delivery.findMany({ where: { matchId: "m1" } });
    expect(rows[0]!.undoneBy).toBeTruthy();
    const events = await db.matchEvent.findMany({ where: { matchId: "m1", type: "reversal" } });
    expect(events).toHaveLength(1);
    // rewound card shows zero runs
    expect((res.card.innings[0] as { runs: number }).runs).toBe(0);
    expect(res.version).toBe(4);
  });

  it("SCORE-009: nothing to undo -> validation error", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedLiveMatch(db);
    await expect(svc.undo("u-scorer", "m1", 2)).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
    });
  });
});

describe("ScoringService.scorerState + history", () => {
  it("SCORE-005/012: state returns version + card + confirmed tail", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedLiveMatch(db);
    await svc.recordDelivery("u-scorer", "m1", ball(1));
    await svc.recordDelivery("u-scorer", "m1", ball(2));
    const s = await svc.scorerState("u-scorer", "m1");
    expect(s.version).toBe(4);
    expect(s.lastDeliveries).toHaveLength(2);
    expect(s.lastDeliveries[1]!.seq).toBe(2);
  });

  it("SCORE-007: state returns XI rosters, dismissed ids and next ball indexes", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedLiveMatch(db);
    await svc.recordDelivery("u-scorer", "m1", ball(1));
    const s = await svc.scorerState("u-scorer", "m1");
    expect(s.next).toEqual({ innings: 1, over: 0, ball: 2 });
    expect(s.xi.teamA.length).toBeGreaterThan(0);
    expect(s.xi.teamB.length).toBeGreaterThan(0);
    expect(s.xi.teamA[0]!.name).toBeTruthy();
    expect(s.names[s.xi.teamA[0]!.playerId]).toBe(s.xi.teamA[0]!.name);
    expect(s.dismissedIds).toEqual([]);
    expect(s.lastBowlerId).toBe("pb1");
  });

  it("TEAM-006: state returns squad rosters + configured playingSquadSize for the lineup editor", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedLiveMatch(db);
    await db.tournament.update({ where: { id: "t1" }, data: { config: { playingSquadSize: 7 } } });
    await db.squadMember.create({ data: { teamId: "ta", playerId: "extra-a" } });
    await db.playerProfile.create({ data: { id: "extra-a", userId: "u-extra-a" } });
    await db.user.create({ data: { id: "u-extra-a", name: "Extra A" } });
    const s = await svc.scorerState("u-scorer", "m1");
    expect(s.playingSquadSize).toBe(7);
    expect(s.squads.teamA.length).toBeGreaterThan(0);
    const extra = s.squads.teamA.find((p) => p.playerId === "extra-a");
    expect(extra?.name).toBe("Extra A");
    expect(s.squads.teamB.length).toBeGreaterThanOrEqual(0);
  });

  it("TEAM-006: generated fixture (toss done, no XI) returns both squads for the lineup editor", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await db.rulesProfile.create({ data: PROFILE });
    await db.tournament.create({ data: { id: "t1" } });
    await db.team.create({ data: { id: "ta" } });
    await db.team.create({ data: { id: "tb" } });
    await db.user.create({ data: { id: "u-scorer", name: "Scorer Sam" } });
    await db.match.create({
      data: {
        id: "m1",
        tournamentId: "t1",
        teamAId: "ta",
        teamBId: "tb",
        status: "toss",
        version: 1,
        activeScorerId: "u-scorer",
        rulesProfileId: "rp1",
        tossWinnerId: "ta",
        tossDecision: "bat",
        publishedAt: new Date(),
      },
    });
    for (const [teamId, p] of [["ta", "sa1"], ["ta", "sa2"], ["tb", "sb1"], ["tb", "sb2"]] as const) {
      await db.squadMember.create({ data: { teamId, playerId: p } });
      await db.playerProfile.create({ data: { id: p, userId: `u-${p}` } });
      await db.user.create({ data: { id: `u-${p}`, name: p.toUpperCase() } });
    }
    const s = await svc.scorerState("u-scorer", "m1");
    expect(s.squads.teamA.map((x) => x.playerId).sort()).toEqual(["sa1", "sa2"]);
    expect(s.squads.teamB.map((x) => x.playerId).sort()).toEqual(["sb1", "sb2"]);
    expect(s.squads.teamA[0]!.name).toBe("SA1");
    expect(s.xi.teamA).toHaveLength(0);
    expect(s.xi.teamB).toHaveLength(0);
  });

  it("SCORE-011: history visible to tournament admin, denied to scorer", async () => {
    const db = prismaMock();
    const { svc } = setup(db);
    await seedLiveMatch(db);
    await svc.recordDelivery("u-scorer", "m1", ball(1));
    await expect(svc.history("u-scorer", "m1")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await db.user.create({ data: { id: "u-admin", name: "Admin" } });
    await db.roleGrant.create({
      data: { userId: "u-admin", role: "tournamentAdmin", scopeType: "tournament", scopeId: "t1" },
    });
    const h = await svc.history("u-admin", "m1");
    expect(h.deliveries).toHaveLength(1);
    expect(h.audits.length).toBeGreaterThan(0);
  });
});
