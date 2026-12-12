import { describe, expect, it } from "vitest";
import type { InningsState, MatchState } from "@apna11/scoring-engine";
import { StatsService } from "./stats.service";
import { ScoringService } from "../matches/scoring.service";
import { prismaMock, type PrismaMock } from "../test/prisma-mock";
import type { PrismaService } from "../prisma/prisma.service";

function fakeState(o: {
  innings: Partial<InningsState>[];
  result?: { type: string; winnerId?: string } | null;
  lineups?: Record<string, string[]>;
  oversPerInnings?: number;
}): MatchState {
  return {
    profile: { oversPerInnings: o.oversPerInnings ?? 5, ballsPerOver: 6 },
    context: { lineups: o.lineups ?? {} },
    innings: o.innings,
    result: o.result ?? null,
  } as unknown as MatchState;
}

function svc(db: PrismaMock, states: Record<string, MatchState>): StatsService {
  const scoring = { deriveState: async (m: { id: string }) => states[m.id] } as unknown as ScoringService;
  return new StatsService(db as unknown as PrismaService, scoring);
}

async function seedTournament(db: PrismaMock) {
  await db.tournament.create({
    data: { id: "t1", status: "live", config: { points: { win: 2, loss: 0, tie: 1, noResult: 1 }, advanceTopN: 1 } },
  });
  await db.team.create({ data: { id: "tmA", name: "Alpha", code: "ALP" } });
  await db.team.create({ data: { id: "tmB", name: "Beta", code: "BET" } });
}

function leagueMatch(db: PrismaMock, id: string, a = "tmA", b = "tmB") {
  return db.match.create({
    data: { id, tournamentId: "t1", stage: "league", teamAId: a, teamBId: b, status: "resultApproved" },
  });
}

describe("StatsService standings (POINTS-001..006)", () => {
  it("POINTS-004: bowled-out innings charges the full over quota to NRR", async () => {
    const db = prismaMock();
    await seedTournament(db);
    await leagueMatch(db, "m1");
    // tmA all out for 40 in 4.0 of 5 overs (lineup 4 -> 3 dismissals = all out);
    // tmB held to 30 off full quota. tmA must be charged 30 balls, not 24.
    const state = fakeState({
      lineups: { tmA: ["a1", "a2", "a3", "a4"], tmB: ["b1", "b2", "b3", "b4"] },
      result: { type: "winRuns", winnerId: "tmA" },
      innings: [
        { battingTeamId: "tmA", bowlingTeamId: "tmB", runs: 40, legalBalls: 24, dismissedIds: ["a1", "a2", "a3"], batsmen: [], bowlers: [] },
        { battingTeamId: "tmB", bowlingTeamId: "tmA", runs: 30, legalBalls: 30, dismissedIds: ["b1"], batsmen: [], bowlers: [] },
      ],
    });
    const s = svc(db, { m1: state });
    await s.recomputeStandings("t1");
    const rows = await s.standings("t1");
    const tmA = rows.find((r) => r.teamId === "tmA")!;
    const tmB = rows.find((r) => r.teamId === "tmB")!;
    expect(tmA.points).toBe(2);
    expect(tmB.lost).toBe(1);
    // 40/5ov - 30/5ov = +2.000; if 24 balls were used it would be 4.000
    expect(tmA.nrr).toBe(2);
    expect(tmB.nrr).toBe(-2);
    expect(tmA.qualified).toBe(true); // advanceTopN: 1
    expect(tmB.qualified).toBe(false);
  });

  it("POINTS-004: a successful chase counts actual balls faced", async () => {
    const db = prismaMock();
    await seedTournament(db);
    await leagueMatch(db, "m1");
    const state = fakeState({
      lineups: { tmA: ["a1"], tmB: ["b1", "b2", "b3", "b4"] },
      result: { type: "winWickets", winnerId: "tmB" },
      innings: [
        { battingTeamId: "tmA", bowlingTeamId: "tmB", runs: 50, legalBalls: 30, dismissedIds: [], batsmen: [], bowlers: [] },
        { battingTeamId: "tmB", bowlingTeamId: "tmA", runs: 51, legalBalls: 25, dismissedIds: ["b1"], batsmen: [], bowlers: [] },
      ],
    });
    const s = svc(db, { m1: state });
    await s.recomputeStandings("t1");
    const tmB = (await s.standings("t1")).find((r) => r.teamId === "tmB")!;
    // 51/(25/6) - 50/5 = 12.24 - 10 = +2.24
    expect(tmB.nrr).toBe(2.24);
  });

  it("POINTS-003: no-result awards NR points and feeds nothing into NRR", async () => {
    const db = prismaMock();
    await seedTournament(db);
    await leagueMatch(db, "m1");
    const state = fakeState({
      result: { type: "noResult" },
      innings: [
        { battingTeamId: "tmA", bowlingTeamId: "tmB", runs: 60, legalBalls: 30, dismissedIds: [], batsmen: [], bowlers: [] },
      ],
    });
    const s = svc(db, { m1: state });
    await s.recomputeStandings("t1");
    const rows = await s.standings("t1");
    for (const r of rows) {
      expect(r.noResult).toBe(1);
      expect(r.points).toBe(1);
      expect(r.nrr).toBe(0);
    }
  });
});

describe("StatsService materialization (STAT-001..004)", () => {
  it("matchPlayerStat rows: batting + bowling from innings, fielding + maidens from the log", async () => {
    const db = prismaMock();
    await seedTournament(db);
    await leagueMatch(db, "m1");
    const state = fakeState({
      innings: [
        {
          battingTeamId: "tmA", bowlingTeamId: "tmB", runs: 40, legalBalls: 30,
          dismissedIds: ["pA1"],
          batsmen: [
            { playerId: "pA1", runs: 30, balls: 20, fours: 4, sixes: 1, out: true, retiredHurt: false },
            { playerId: "pA2", runs: 10, balls: 10, fours: 1, sixes: 0, out: false, retiredHurt: false },
          ],
          bowlers: [{ playerId: "pB1", legalBalls: 7, runs: 8, wickets: 1, wides: 0, noBalls: 0 }],
        },
      ],
    });
    // over 0: six dots by pB1 = maiden; over 1: caught off pB1, fielder pB2.
    for (let ball = 1; ball <= 6; ball++) {
      await db.delivery.create({ data: { matchId: "m1", innings: 1, over: 0, ball, bowlerId: "pB1", runs: 0 } });
    }
    await db.delivery.create({
      data: { matchId: "m1", innings: 1, over: 1, ball: 1, bowlerId: "pB1", runs: 0, wicket: { kind: "caught", outPlayerId: "pA1", fielderIds: ["pB2"] } },
    });
    const s = svc(db, { m1: state });
    await s.recomputeMatch("m1");
    const rows = db.matchPlayerStat.rows;
    const pA1 = rows.find((r) => r.playerId === "pA1")!;
    expect(pA1).toMatchObject({ teamId: "tmA", runs: 30, balls: 20, fours: 4, sixes: 1, notOut: false });
    expect(rows.find((r) => r.playerId === "pA2")).toMatchObject({ notOut: true });
    expect(rows.find((r) => r.playerId === "pB1")).toMatchObject({ teamId: "tmB", ballsBowled: 7, wicketsTaken: 1, maidens: 1 });
    expect(rows.find((r) => r.playerId === "pB2")).toMatchObject({ teamId: "tmB", catches: 1 });
    // STAT-001: idempotent — recompute replaces, never duplicates
    await s.recomputeMatch("m1");
    expect(db.matchPlayerStat.rows.filter((r) => r.playerId === "pA1")).toHaveLength(1);
  });

  it("STAT-005: partnerships derived from the log, broken by pair change and innings", async () => {
    const db = prismaMock();
    await seedTournament(db);
    await leagueMatch(db, "m1");
    await db.match.update({ where: { id: "m1" }, data: { publishedAt: new Date() } });
    await db.user.create({ data: { id: "u1", name: "Ravi" } });
    await db.user.create({ data: { id: "u2", name: "Amit" } });
    await db.user.create({ data: { id: "u3", name: "Sonu" } });
    await db.playerProfile.create({ data: { id: "p1", userId: "u1" } });
    await db.playerProfile.create({ data: { id: "p2", userId: "u2" } });
    await db.playerProfile.create({ data: { id: "p3", userId: "u3" } });
    // p1+p2: 4 legal balls 8 off-bat runs + a wide (counts to runs, not balls);
    // p1 out -> p1+p3: 2 balls 3 runs; innings 2: p2+p3 fresh pair.
    for (const [seq, innings, striker, nonStriker, runs, extras] of [
      [1, 1, "p1", "p2", 2, null],
      [2, 1, "p2", "p1", 4, null],
      [3, 1, "p1", "p2", 0, { type: "wide", runs: 1 }],
      [4, 1, "p2", "p1", 1, null],
      [5, 1, "p1", "p2", 1, null],
      [6, 1, "p3", "p2", 2, null],
      [7, 1, "p2", "p3", 1, null],
      [8, 2, "p2", "p3", 6, null],
    ] as const) {
      await db.delivery.create({
        data: { matchId: "m1", seq, innings, over: 0, ball: seq, strikerId: striker, nonStrikerId: nonStriker, runs, extras },
      });
    }
    const s = svc(db, {});
    const res = await s.partnerships("m1");
    expect(res).toHaveLength(2);
    await leagueMatch(db, "mDraft"); // unpublished draft: no publishedAt
    await db.delivery.create({ data: { matchId: "mDraft", seq: 1, innings: 1, over: 0, ball: 1, strikerId: "p1", nonStrikerId: "p2", runs: 4 } });
    await expect(s.partnerships("mDraft")).rejects.toThrow(/not found/i);
    expect(res[0]!.partnerships[0]).toMatchObject({ wicketNo: 1, runs: 9, balls: 4 });
    expect(res[0]!.partnerships[0]!.pair.map((x) => x.name).sort()).toEqual(["Amit", "Ravi"]);
    expect(res[0]!.partnerships[1]).toMatchObject({ wicketNo: 2, runs: 3, balls: 2 });
    expect(res[1]).toMatchObject({ innings: 2 });
    expect(res[1]!.partnerships[0]).toMatchObject({ wicketNo: 1, runs: 6, balls: 1 });
  });

  it("a match approved without ever reaching toss materializes zero stats", async () => {
    const db = prismaMock();
    await seedTournament(db);
    await leagueMatch(db, "m1");
    const failing = { deriveState: async () => Promise.reject(new Error("no toss")) } as unknown as ScoringService;
    const s = new StatsService(db as unknown as PrismaService, failing);
    await s.recomputeMatch("m1"); // must not throw
    expect(db.matchPlayerStat.rows).toHaveLength(0);
  });
});

describe("StatsService leaderboard + career (STAT-002..007)", () => {
  async function seedStats(db: PrismaMock) {
    await db.tournament.create({ data: { id: "t1", status: "live" } });
    await db.user.create({ data: { id: "u1", name: "Ravi" } });
    await db.user.create({ data: { id: "u2", name: "Amit" } });
    await db.playerProfile.create({ data: { id: "p1", userId: "u1" } });
    await db.playerProfile.create({ data: { id: "p2", userId: "u2" } });
    await db.team.create({ data: { id: "tmA", name: "Alpha" } });
    for (const [matchId, runs, wickets, catches] of [["m1", 30, 0, 1], ["m2", 40, 2, 0]] as const) {
      await db.matchPlayerStat.create({
        data: { matchId, tournamentId: "t1", teamId: "tmA", playerId: "p1", runs, balls: 20, fours: 2, sixes: 1, ballsBowled: 6, runsConceded: 10, wicketsTaken: wickets, catches },
      });
    }
    await db.matchPlayerStat.create({
      data: { matchId: "m1", tournamentId: "t1", teamId: "tmA", playerId: "p2", runs: 80, balls: 40, ballsBowled: 12, runsConceded: 30, wicketsTaken: 1 },
    });
  }

  it("batting sorts by runs; bowling by wickets; fielding lists only dismissals", async () => {
    const db = prismaMock();
    await seedStats(db);
    const s = svc(db, {});
    const lb = await s.leaderboard("t1");
    expect(lb.batting[0]).toMatchObject({ playerId: "p2", name: "Amit", runs: 80 });
    expect(lb.batting[1]).toMatchObject({ playerId: "p1", name: "Ravi", runs: 70, matches: 2, innings: 2 });
    expect(lb.bowling[0]).toMatchObject({ playerId: "p1", wickets: 2, best: "2/10" });
    expect(lb.fielding).toHaveLength(1);
    expect(lb.fielding[0]).toMatchObject({ playerId: "p1", catches: 1 });
  });

  it("playerCareer aggregates; empty history returns zeroed shape", async () => {
    const db = prismaMock();
    await seedStats(db);
    const s = svc(db, {});
    const career = await s.playerCareer("p1");
    expect(career).toMatchObject({ matches: 2, innings: 2, runs: 70, wickets: 2, catches: 1 });
    const empty = await s.playerCareer("nobody");
    expect(empty.matches).toBe(0);
  });
});
