/**
 * DEMO-001..006 — full demo tournament seed.
 *
 * Creates one believable village tournament: 4 teams × 11 players,
 * venues, a league + knockout fixture list, two completed matches with
 * approved results, and one LIVE match mid-chase — all scored as real
 * delivery logs replayed through @apna11/scoring-engine, so every
 * derived scorecard, margin and (later) points table is consistent.
 *
 * Idempotent: every row uses a stable `demo-*` id; re-running upserts
 * the catalog rows and rebuilds the demo match logs from scratch.
 *
 * Never automatic in production: refuses when NODE_ENV=production
 * unless ALLOW_DEMO_SEED=1 is set explicitly (DEMO-006).
 *
 * Run: pnpm --filter @apna11/api db:seed:demo   (root: pnpm db:seed:demo)
 */
/* eslint-disable no-console */
import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcryptjs";

/** Documented demo password for seeded users (staging smoke only). */
let DEMO_HASH = "";
import type { MatchContext } from "@apna11/scoring-engine";
import { simulateCompleted, simulateLive, type SimResult } from "./match-sim";
import {
  at, BOWL_STYLES, NEARBY_VILLAGES, ORG, PLAYERS, RP, SCORER, TEAMS, TID, VENUES, xiOf,
} from "./demo-data";

const prisma = new PrismaClient();

if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "1") {
  console.error("demo seed refused in production — set ALLOW_DEMO_SEED=1 to opt in (DEMO-006)");
  process.exit(1);
}

const NOTES_4 = ["Cracked through covers", "Guided to third man boundary", "Short and punished", "Edges past the keeper — lucky!"];
const NOTES_6 = ["Huge hit into the mango trees", "Straight over the sightscreen", "Swept clean over square leg"];

interface Fixture {
  id: string; stage: string; status: string; venue: string; at: Date;
  round?: number; stageLabel?: string;
  a?: number; b?: number; aSrc?: string; bSrc?: string;
}

async function seedCatalog(now: number) {
  const D = 24 * 3600_000;
  await prisma.rulesProfile.upsert({
    where: { id: RP },
    update: {},
    create: {
      id: RP, name: "Demo tennis-ball 10-over",
      oversPerInnings: 10, ballsPerOver: 6, playersPerSide: 11, bowlerOverCap: 2,
      wideRuns: 1, wideRebowl: true, noBallRuns: 1, noBallRebowl: true, freeHit: true,
      freeHitDismissals: ["runOut", "stumped"], lbwEnabled: false, lastManBatting: false,
      boundaryFour: 4, boundarySix: 6, allRunOnly: false, crossOnWicket: false,
      noConsecutiveOvers: true, minOversForResult: 5,
      superOverEnabled: true, superOverOvers: 1, superOverWickets: 2,
    },
  });
  DEMO_HASH = await bcrypt.hash("Demo@12345", 10);
  const demoUser = (id: string, phone: string, name: string, extra: Record<string, unknown> = {}) => ({
    id, phone, name, email: `${id}@apna11.test`,
    status: "active", phoneVerifiedAt: new Date(), passwordHash: DEMO_HASH, ...extra,
  });
  await prisma.user.upsert({ where: { phone: "+919900000099" }, update: {}, create: demoUser(ORG, "+919900000099", "Demo Organizer", { canCreateTournament: true }) });
  await prisma.user.upsert({ where: { phone: "+919900000098" }, update: {}, create: demoUser(SCORER, "+919900000098", "Demo Scorer") });
  await prisma.tournament.upsert({
    where: { id: TID },
    update: { status: "live" },
    create: {
      id: TID, name: "Rampur Premier League", season: "2026", village: "Rampur",
      status: "live",
      description: "Annual 10-over tennis-ball tournament — 4 village teams, league + knockout.",
      eligibilityText: "Open to players from Rampur block; one team per player.",
      startDate: new Date(now - 2 * D), endDate: new Date(now + 8 * D),
      playerRegOpenAt: new Date(now - 20 * D), playerRegCloseAt: new Date(now - 5 * D),
      teamRegOpenAt: new Date(now - 15 * D), teamRegCloseAt: new Date(now - 4 * D),
      rulesProfileId: RP,
      config: { format: "league+knockout", squadSize: 11, playingSquadSize: 11, points: { win: 2, loss: 0, tie: 1, noResult: 1 } },
    },
  });
  for (const v of VENUES) {
    await prisma.venue.upsert({ where: { id: v.id }, update: { name: v.name, locality: v.locality }, create: { ...v, tournamentId: TID } });
  }
}

async function seedTeamsAndPlayers() {
  for (const [t, team] of TEAMS.entries()) {
    for (const [i, p] of at(PLAYERS, t).entries()) {
      const bat = i % 4 === 1 ? "Left-hand bat" : "Right-hand bat";
      const bowl =
        p.category === "bowler" || p.category === "allrounder"
          ? at(BOWL_STYLES, (t * 3 + i) % BOWL_STYLES.length)
          : null;
      await prisma.user.upsert({
        where: { phone: `+9199001${t}${String(i + 1).padStart(2, "0")}1` },
        update: {},
        create: {
          id: p.userId, phone: `+9199001${t}${String(i + 1).padStart(2, "0")}1`, name: p.name,
          email: `${p.userId}@apna11.test`, status: "active",
          phoneVerifiedAt: new Date(), passwordHash: DEMO_HASH,
        },
      });
      await prisma.playerProfile.upsert({
        where: { id: p.profileId },
        update: {},
        create: {
          id: p.profileId, userId: p.userId,
          village: i % 3 === 0 ? team.village : at(NEARBY_VILLAGES, (t + i) % NEARBY_VILLAGES.length),
          category: p.category, battingStyle: bat, bowlingStyle: bowl,
          bio: `${p.category === "keeper" ? "Wicket-keeper" : p.category} from ${team.village}. Plays in the local league every season.`,
        },
      });
      await prisma.tournamentRegistration.upsert({
        where: { tournamentId_playerId: { tournamentId: TID, playerId: p.profileId } },
        update: { status: "approved" },
        create: { id: `demo-reg-${team.tag}-${i + 1}`, tournamentId: TID, playerId: p.profileId, status: "approved" },
      });
    }
    await prisma.team.upsert({
      where: { id: team.id },
      update: { status: "approved" },
      create: {
        id: team.id, tournamentId: TID, name: team.name, code: team.code,
        village: team.village, status: "approved", feeStatus: "paid", ownerId: at(at(PLAYERS, t), 0).userId,
      },
    });
    for (const [i, p] of at(PLAYERS, t).entries()) {
      await prisma.squadMember.upsert({
        where: { teamId_playerId: { teamId: team.id, playerId: p.profileId } },
        update: { status: "active" },
        create: {
          id: `demo-sm-${team.tag}-${i + 1}`, teamId: team.id, playerId: p.profileId,
          jerseyNo: i + 1, jerseyName: at(p.name.split(" "), 1).toUpperCase(), status: "active",
        },
      });
    }
  }
}

function buildFixtures(now: number): Fixture[] {
  const D = 24 * 3600_000, H = 3600_000, MIN = 60_000;
  const M = (id: string) => `demo-${id}`;
  const day = (offsetDays: number, hour: number) => new Date(now + offsetDays * D - (now % D) + (hour - 5) * H); // ~IST
  return [
    { id: M("m1"), stage: "league", round: 1, a: 0, b: 1, venue: at(VENUES, 0).id, at: day(-2, 10), status: "resultApproved" },
    { id: M("m2"), stage: "league", round: 1, a: 2, b: 3, venue: at(VENUES, 1).id, at: day(-2, 16), status: "resultApproved" },
    { id: M("m3"), stage: "league", round: 2, a: 0, b: 2, venue: at(VENUES, 0).id, at: new Date(now - 80 * MIN), status: "live" },
    { id: M("m4"), stage: "league", round: 2, a: 1, b: 3, venue: at(VENUES, 1).id, at: day(1, 10), status: "scheduled" },
    { id: M("m5"), stage: "league", round: 3, a: 0, b: 3, venue: at(VENUES, 0).id, at: day(2, 10), status: "scheduled" },
    { id: M("m6"), stage: "league", round: 3, a: 1, b: 2, venue: at(VENUES, 1).id, at: day(3, 16), status: "scheduled" },
    { id: M("sf1"), stage: "knockout", stageLabel: "Semi Final 1", aSrc: "seed:1", bSrc: "seed:4", venue: at(VENUES, 0).id, at: day(5, 10), status: "scheduled" },
    { id: M("sf2"), stage: "knockout", stageLabel: "Semi Final 2", aSrc: "seed:2", bSrc: "seed:3", venue: at(VENUES, 1).id, at: day(5, 16), status: "scheduled" },
    { id: M("final"), stage: "final", stageLabel: "Final", aSrc: `W:${M("sf1")}`, bSrc: `W:${M("sf2")}`, venue: at(VENUES, 0).id, at: day(8, 16), status: "scheduled" },
  ];
}

async function seedFixtures(now: number): Promise<Fixture[]> {
  const matches = buildFixtures(now);
  const matchIds = matches.map((x) => x.id);
  // wipe replayable demo rows (DEMO-006 idempotency)
  await prisma.delivery.deleteMany({ where: { matchId: { in: matchIds } } });
  await prisma.matchEvent.deleteMany({ where: { matchId: { in: matchIds } } });
  await prisma.playingXi.deleteMany({ where: { matchId: { in: matchIds } } });
  await prisma.matchResult.deleteMany({ where: { matchId: { in: matchIds } } });
  await prisma.roleGrant.deleteMany({ where: { scopeType: "match", scopeId: { in: matchIds } } });
  for (const fx of matches) {
    await prisma.match.upsert({
      where: { id: fx.id },
      update: {},
      create: {
        id: fx.id, tournamentId: TID, stage: fx.stage, round: fx.round ?? null,
        stageLabel: fx.stageLabel ?? null,
        teamAId: fx.a !== undefined ? at(TEAMS, fx.a).id : null,
        teamBId: fx.b !== undefined ? at(TEAMS, fx.b).id : null,
        teamASource: fx.aSrc ?? null, teamBSource: fx.bSrc ?? null,
        venueId: fx.venue, startsAt: fx.at, status: "scheduled",
        rulesProfileId: RP, publishedAt: new Date(now - 2 * 24 * 3600_000),
      },
    });
  }
  return matches;
}

type PlayedFixture = Fixture & { a: number; b: number };

/** Events + delivery rows mirroring the real write path (SCORE-001/006). */
async function writeMatchLog(
  fx: PlayedFixture,
  ctx: MatchContext,
  sim: SimResult,
  t0: number,
) {
  const MIN = 60_000;
  let eseq = 1;
  const ev = (type: string, payload: object, at: Date) =>
    prisma.matchEvent.create({ data: { id: `demo-ev-${fx.id}-${eseq}`, matchId: fx.id, seq: eseq++, type, payload: payload as never, at } });
  await ev("scorer_change", { from: null, to: SCORER }, new Date(t0 - 25 * MIN));
  await ev("toss", { winnerId: ctx.toss.winnerId, decision: ctx.toss.decision }, new Date(t0 - 20 * MIN));
  await ev("status_change", { from: "toss", to: "live" }, new Date(t0 - 15 * MIN));

  for (const [i, d] of sim.deliveries.entries()) {
    const at = new Date(t0 + i * 45_000);
    await prisma.delivery.create({
      data: {
        id: `demo-d-${fx.id}-${i + 1}`, matchId: fx.id, seq: i + 1,
        innings: d.innings, over: d.over, ball: d.ball,
        strikerId: d.strikerId, nonStrikerId: d.nonStrikerId, bowlerId: d.bowlerId,
        runs: d.runsOffBat,
        ...(d.extras ? { extras: d.extras as never } : {}),
        ...(d.wicket ? { wicket: d.wicket as never } : {}),
        freeHit: d.freeHit ?? false, crossedOnWicket: d.crossedOnWicket ?? false,
        ...(d.runsOffBat === 6 ? { note: NOTES_6[i % NOTES_6.length] } : {}),
        ...(d.runsOffBat === 4 ? { note: NOTES_4[i % NOTES_4.length] } : {}),
        recordedBy: SCORER,
        idempotencyKey: `demo-${fx.id}-${i + 1}`,
        createdAt: at,
      },
    });
    if (sim.breakAfterSeq.includes(i + 1)) {
      await ev("innings_break", { innings: 0, superOverPending: false }, new Date(at.getTime() + 10_000));
    }
  }
  return eseq;
}

async function seedPlayedMatch(pm: { fx: PlayedFixture; seed: number; toss: { winner: number; decision: "bat" | "field" } }) {
  const MIN = 60_000;
  const fx = pm.fx;
  const teamA = at(TEAMS, fx.a).id, teamB = at(TEAMS, fx.b).id;
  const ctx: MatchContext = {
    teamAId: teamA, teamBId: teamB,
    lineups: { [teamA]: xiOf(fx.a), [teamB]: xiOf(fx.b) },
    toss: { winnerId: at(TEAMS, pm.toss.winner).id, decision: pm.toss.decision },
  };
  const sim = fx.status === "live" ? simulateLive(ctx, pm.seed, 32) : simulateCompleted(ctx, pm.seed);

  // XIs (captain = first squad player, keeper = third)
  for (const t of [fx.a, fx.b]) {
    for (const [i, p] of at(PLAYERS, t).entries()) {
      await prisma.playingXi.create({
        data: {
          id: `demo-xi-${fx.id}-${t}-${i}`, matchId: fx.id, teamId: at(TEAMS, t).id,
          playerId: p.profileId, role: i === 0 ? "captain" : i === 2 ? "keeper" : "player",
        },
      });
    }
  }

  // match events + delivery log, mirroring the real write path
  const t0 = fx.at.getTime();
  const nextEseq = await writeMatchLog(fx, ctx, sim, t0);

  const isLive = fx.status === "live";
  if (!isLive) {
    const endAt = t0 + sim.deliveries.length * 45_000 + 40 * MIN;
    await prisma.matchEvent.create({
      data: {
        id: `demo-ev-${fx.id}-${nextEseq}`, matchId: fx.id, seq: nextEseq,
        type: "status_change", payload: { from: "completed", to: "resultApproved" }, at: new Date(endAt),
      },
    });
    const r = sim.state.result;
    if (!r) throw new Error(`sim: no result for ${fx.id}`);
    const margin =
      r.type === "winRuns" ? `won by ${r.margin} runs`
      : r.type === "winWickets" ? `won by ${r.margin} wickets`
      : r.type === "tie" ? "match tied" : "no result";
    await prisma.matchResult.create({
      data: {
        id: `demo-res-${fx.id}`, matchId: fx.id,
        winnerId: r.winnerId ?? null, margin, status: "approved",
        approvedBy: ORG, approvedAt: new Date(endAt),
      },
    });
  }

  await prisma.roleGrant.create({
    data: { id: `demo-rg-${fx.id}`, userId: SCORER, role: "scorer", scopeType: "match", scopeId: fx.id },
  });
  await prisma.match.update({
    where: { id: fx.id },
    data: {
      status: isLive ? "live" : "resultApproved",
      version: sim.deliveries.length + (isLive ? 1 : 2), // start transition + per-delivery bump (+ approve)
      tossWinnerId: ctx.toss.winnerId, tossDecision: ctx.toss.decision,
      activeScorerId: SCORER,
    },
  });
}

async function main() {
  const now = Date.now();
  await seedCatalog(now);
  await seedTeamsAndPlayers();
  const matches = await seedFixtures(now);
  const played = [
    { fx: at(matches, 0) as PlayedFixture, seed: 1101, toss: { winner: 0, decision: "bat" as const } },
    { fx: at(matches, 1) as PlayedFixture, seed: 2202, toss: { winner: 3, decision: "field" as const } },
    { fx: at(matches, 2) as PlayedFixture, seed: 3303, toss: { winner: 0, decision: "field" as const } },
  ];
  for (const pm of played) await seedPlayedMatch(pm);

  await prisma.roleGrant.upsert({
    where: { id: "demo-rg-organizer" },
    update: {},
    create: { id: "demo-rg-organizer", userId: ORG, role: "organizer", scopeType: "tournament", scopeId: TID },
  });
  await prisma.announcement.upsert({
    where: { id: "demo-ann-1" },
    update: {},
    create: {
      id: "demo-ann-1", tournamentId: TID,
      title: "RPL 2026 — league stage underway",
      body: "Semi-finals on day 6 at Rampur School Ground. Captains: submit playing XI 30 minutes before the toss.",
      publishedAt: new Date(now - 24 * 3600_000),
    },
  });

  const inn1 = await prisma.delivery.count({ where: { matchId: "demo-m3", innings: 1 } });
  const inn2 = await prisma.delivery.count({ where: { matchId: "demo-m3", innings: 2 } });
  console.log("demo seed complete:");
  console.log(`  tournament ${TID} — 4 teams, 44 players, 2 venues, 9 fixtures`);
  console.log(`  played: demo-m1, demo-m2 (approved) · demo-m3 LIVE (${inn1} + ${inn2} balls logged)`);
  console.log(`  scorer login: +919900000098 (OTP 123456 in dev) on match demo-m3`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
