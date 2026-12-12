/**
 * Ball-by-ball simulator — drives @apna11/scoring-engine exactly the
 * way a scorer would, so seeded logs satisfy every engine invariant
 * (DEMO-003/004). Deterministic: seeded mulberry32 RNG.
 */
import {
  createMatch,
  applyDelivery,
  type Delivery as EngineDelivery,
  type DismissalKind,
  type InningsState,
  type MatchContext,
  type MatchState,
} from "@apna11/scoring-engine";
import { at, bowlersOf, TEAMS, ENGINE_PROFILE } from "./demo-data";

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BAT_RUNS = [0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 3, 4, 4, 6, 1, 0]; // ~1.6/ball

interface Outcome {
  runsOffBat?: number;
  extras?: { type: "wide" | "noBall"; runs: number };
  wicket?: { kind: DismissalKind; outPlayerId: string; fielderIds?: string[] };
}

function pickOutcome(rng: () => number, freeHit: boolean, bowlingXI: string[]): Outcome {
  const r = rng();
  if (r < 0.035) return { extras: { type: "wide", runs: rng() < 0.25 ? 2 : 1 } };
  if (r < 0.05) {
    const batRuns = at(BAT_RUNS, Math.floor(rng() * BAT_RUNS.length));
    return { runsOffBat: batRuns, extras: { type: "noBall", runs: 1 + batRuns } };
  }
  const wicketP = freeHit ? 0.025 : 0.078;
  if (r < 0.05 + wicketP) {
    const kinds: DismissalKind[] = freeHit
      ? ["runOut"]
      : ["bowled", "caught", "caught", "bowled", "runOut", "stumped", "hitWicket"];
    const kind = at(kinds, Math.floor(rng() * kinds.length));
    const fielder =
      kind === "runOut" || kind === "caught" || kind === "stumped"
        ? [at(bowlingXI, Math.floor(rng() * bowlingXI.length))]
        : undefined;
    return { wicket: { kind, outPlayerId: "", ...(fielder ? { fielderIds: fielder } : {}) } };
  }
  return { runsOffBat: at(BAT_RUNS, Math.floor(rng() * BAT_RUNS.length)) };
}

function nextBatsman(xi: string[], inn: InningsState, alsoExclude: string[] = []): string {
  const busy = new Set([inn.strikerId, inn.nonStrikerId, ...alsoExclude]);
  const nxt = xi.find((p) => !inn.dismissedIds.includes(p) && !busy.has(p));
  if (!nxt) throw new Error("sim: no batsman left");
  return nxt;
}

function pickBowler(inn: InningsState | undefined, pool: string[]): string {
  if (!inn) return at(pool, 0); // first over of a fresh innings
  const bpo = ENGINE_PROFILE.ballsPerOver, cap = ENGINE_PROFILE.bowlerOverCap;
  const eligible = pool.filter(
    (p) =>
      p !== inn.previousOverBowlerId &&
      (inn.bowlers.find((b) => b.playerId === p)?.legalBalls ?? 0) < cap * bpo,
  );
  const sorted = [...eligible].sort(
    (a, b) =>
      (inn.bowlers.find((x) => x.playerId === a)?.legalBalls ?? 0) -
      (inn.bowlers.find((x) => x.playerId === b)?.legalBalls ?? 0),
  );
  if (!sorted.length) throw new Error("sim: no eligible bowler");
  return at(sorted, 0);
}

export interface SimResult {
  deliveries: EngineDelivery[];
  /** delivery seqs after which an innings_break event was written */
  breakAfterSeq: number[];
  state: MatchState;
}

/** Who is on the field for the next ball. */
function pickParticipants(
  state: MatchState,
  deliveries: EngineDelivery[],
  breaking: boolean,
): { batXI: string[]; bowlXI: string[]; striker: string; nonStriker: string; bowler: string } {
  const inn = at(state.innings, state.currentInnings);
  const battingTeam = breaking ? inn.bowlingTeamId : inn.battingTeamId;
  const bowlingTeam = breaking ? inn.battingTeamId : inn.bowlingTeamId;
  const batXI = state.context.lineups[battingTeam] ?? [];
  const bowlXI = state.context.lineups[bowlingTeam] ?? [];
  if (!batXI.length || !bowlXI.length) throw new Error("sim: lineup missing");

  const striker = breaking ? at(batXI, 0) : (inn.strikerId ?? nextBatsman(batXI, inn));
  const nonStriker = breaking ? at(batXI, 1) : (inn.nonStrikerId ?? nextBatsman(batXI, inn, [striker]));
  const pool = bowlersOf(TEAMS.findIndex((x) => x.id === bowlingTeam));
  const atOverStart = inn.legalBalls % ENGINE_PROFILE.ballsPerOver === 0;
  const bowler =
    breaking || state.awaitingBowler || atOverStart
      ? pickBowler(breaking ? undefined : inn, pool)
      : at(deliveries, deliveries.length - 1).bowlerId;
  return { batXI, bowlXI, striker, nonStriker, bowler };
}

/** One delivery against the current state — participants + outcome. */
function buildDelivery(
  state: MatchState,
  deliveries: EngineDelivery[],
  rng: () => number,
  breaking: boolean,
): EngineDelivery {
  const inn = at(state.innings, state.currentInnings);
  const p = pickParticipants(state, deliveries, breaking);
  const d: EngineDelivery = {
    innings: breaking ? state.innings.length + 1 : state.currentInnings + 1,
    over: breaking ? 0 : Math.floor(inn.legalBalls / ENGINE_PROFILE.ballsPerOver),
    ball: breaking ? 1 : (inn.legalBalls % ENGINE_PROFILE.ballsPerOver) + 1,
    strikerId: p.striker,
    nonStrikerId: p.nonStriker,
    bowlerId: p.bowler,
    runsOffBat: 0,
    idempotencyKey: `sim-${deliveries.length + 1}`,
  };
  const freeHit = state.nextBallFreeHit;
  const out = pickOutcome(rng, freeHit, p.bowlXI);
  d.runsOffBat = out.runsOffBat ?? 0;
  if (out.extras) d.extras = out.extras;
  if (out.wicket) d.wicket = { ...out.wicket, outPlayerId: p.striker };
  if (freeHit) d.freeHit = true;
  return d;
}

function simulate(ctx: MatchContext, rngSeed: number, opts: { liveChaseBalls?: number } = {}): SimResult {
  const rng = mulberry32(rngSeed);
  let state = createMatch(ctx, ENGINE_PROFILE);
  const deliveries: EngineDelivery[] = [];
  const breakAfterSeq: number[] = [];

  while (state.phase === "live" || state.phase === "inningsBreak") {
    if (deliveries.length > 400) throw new Error("sim: safety cap");
    if (
      opts.liveChaseBalls &&
      state.innings.length === 2 &&
      at(state.innings, 1).legalBalls >= opts.liveChaseBalls
    ) {
      return { deliveries, breakAfterSeq, state };
    }
    const d = buildDelivery(state, deliveries, rng, state.phase === "inningsBreak");
    state = applyDelivery(state, d);
    deliveries.push(d);
    if (state.phase === "inningsBreak") breakAfterSeq.push(deliveries.length);
  }
  return { deliveries, breakAfterSeq, state };
}

/** Completed match; retries with a fresh seed if it ties into a super over. */
export function simulateCompleted(ctx: MatchContext, baseSeed: number): SimResult {
  for (let s = baseSeed; s < baseSeed + 60; s++) {
    try {
      const r = simulate(ctx, s);
      if (r.state.phase === "completed" && r.state.result && !r.state.superOverPending) return r;
    } catch {
      continue;
    }
  }
  throw new Error("sim: could not produce a clean completed match");
}

/** Live match stopped mid-chase; retries until the chase is genuinely in-flight. */
export function simulateLive(ctx: MatchContext, baseSeed: number, chaseBalls: number): SimResult {
  for (let s = baseSeed; s < baseSeed + 60; s++) {
    try {
      const r = simulate(ctx, s, { liveChaseBalls: chaseBalls });
      const inn2 = r.state.innings[1];
      if (r.state.phase === "live" && inn2 && inn2.legalBalls >= chaseBalls && inn2.target !== null && inn2.runs < inn2.target) {
        return r;
      }
    } catch {
      continue;
    }
  }
  throw new Error("sim: could not produce a mid-chase live match");
}
