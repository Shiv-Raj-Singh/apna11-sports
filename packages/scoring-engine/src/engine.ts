import { EngineError } from "./errors";
import { closeInningsIfEnded, newInnings, openNextInnings } from "./lifecycle";
import type {
  Delivery,
  InningsState,
  MatchContext,
  MatchState,
  RulesProfile,
  Wicket,
} from "./types";

/** Fresh match: toss decides who bats innings 1 (MATCH-001 applied). */
export function createMatch(context: MatchContext, profile: RulesProfile): MatchState {
  const battingFirst =
    context.toss.decision === "bat" ? context.toss.winnerId : otherTeam(context, context.toss.winnerId);
  const first = newInnings(battingFirst, otherTeam(context, battingFirst));
  return {
    phase: "live",
    context,
    profile,
    innings: [first],
    currentInnings: 0,
    nextBallFreeHit: false,
    awaitingBatsman: false,
    awaitingBowler: false,
    result: null,
    superOverPending: false,
  };
}

function otherTeam(ctx: MatchContext, teamId: string): string {
  return teamId === ctx.teamAId ? ctx.teamBId : ctx.teamAId;
}

const BOWLER_CREDIT_WICKETS = new Set(["bowled", "caught", "stumped", "hitWicket", "lbw"]);
const NO_DISMISSAL = new Set(["retiredHurt"]);
const RETIRE_KINDS = new Set(["retiredHurt", "retiredOut"]);

function isLegalBall(d: Delivery, p: RulesProfile): boolean {
  if (!d.extras) return true;
  if (d.extras.type === "wide") return !p.wideRebowl;
  if (d.extras.type === "noBall") return !p.noBallRebowl;
  return false; // correction never counts
}


/**
 * Validate + apply one delivery. Pure: returns a NEW MatchState;
 * throws EngineError on any rule violation.
 */
export function applyDelivery(prev: MatchState, d: Delivery): MatchState {
  const p = prev.profile;
  if (prev.phase !== "live" && prev.phase !== "inningsBreak") {
    throw new EngineError("MATCH_OVER", `match is ${prev.phase}`);
  }

  const state = structuredClone(prev);
  let inn = state.innings[state.currentInnings];

  // ---- innings transition (innings break -> next innings) ----
  if (state.phase === "inningsBreak") {
    if (d.innings !== state.innings.length + 1) {
      throw new EngineError("BALL_SEQUENCE", `expected innings ${state.innings.length + 1}`);
    }
    inn = openNextInnings(state);
    state.phase = "live";
  } else if (d.innings !== state.currentInnings + 1) {
    throw new EngineError("BALL_SEQUENCE", `expected innings ${state.currentInnings + 1}`);
  }
  if (!inn) throw new EngineError("INNINGS_CLOSED", "no current innings");

  // ---- sequence ----
  const expectedOver = Math.floor(inn.legalBalls / p.ballsPerOver);
  const expectedBall = (inn.legalBalls % p.ballsPerOver) + 1;
  if (d.over !== expectedOver || d.ball !== expectedBall) {
    throw new EngineError(
      "BALL_SEQUENCE",
      `expected over ${expectedOver} ball ${expectedBall}, got ${d.over}.${d.ball}`,
    );
  }

  // ---- participant validity ----
  const battingXI = state.context.lineups[inn.battingTeamId] ?? [];
  const bowlingXI = state.context.lineups[inn.bowlingTeamId] ?? [];
  for (const [pid, code, list] of [
    [d.strikerId, "INVALID_STRIKER", battingXI],
    [d.nonStrikerId, "INVALID_NON_STRIKER", battingXI],
    [d.bowlerId, "INVALID_BOWLER", bowlingXI],
  ] as const) {
    if (!list.includes(pid)) throw new EngineError(code, `${pid} not in XI`);
  }
  if (d.strikerId === d.nonStrikerId) {
    throw new EngineError("INVALID_NON_STRIKER", "striker and non-striker differ");
  }
  if (inn.dismissedIds.includes(d.strikerId) || inn.dismissedIds.includes(d.nonStrikerId)) {
    throw new EngineError("BATSMAN_OUT", "dismissed player cannot bat");
  }
  if (inn.strikerId !== null && inn.strikerId !== d.strikerId) {
    throw new EngineError("INVALID_STRIKER", `expected striker ${inn.strikerId}`);
  }
  if (inn.nonStrikerId !== null && inn.nonStrikerId !== d.nonStrikerId) {
    throw new EngineError("INVALID_NON_STRIKER", `expected non-striker ${inn.nonStrikerId}`);
  }

  // ---- bowler constraints (RULE-012) ----
  const bowler = inn.bowlers.find((b) => b.playerId === d.bowlerId);
  const bowlerBalls = bowler?.legalBalls ?? 0;
  if (bowlerBalls + 1 > p.bowlerOverCap * p.ballsPerOver && isLegalBall(d, p)) {
    throw new EngineError("BOWLER_OVER_CAP", `${d.bowlerId} at ${p.bowlerOverCap} over cap`);
  }
  const atOverStart = inn.legalBalls % p.ballsPerOver === 0;
  if (p.noConsecutiveOvers && atOverStart && inn.previousOverBowlerId === d.bowlerId) {
    throw new EngineError("BOWLER_CONSECUTIVE", `${d.bowlerId} cannot bowl consecutive overs`);
  }

  // ---- free hit consistency (RULE-007) ----
  const freeHitActive = state.nextBallFreeHit;
  if ((d.freeHit ?? false) !== freeHitActive) {
    throw new EngineError(
      "FREE_HIT_FLAG_MISMATCH",
      `delivery.freeHit=${d.freeHit ?? false} but derived ${freeHitActive}`,
    );
  }

  // ---- wicket rules ----
  const w = d.wicket;
  if (w) {
    if (d.extras?.type === "correction") {
      throw new EngineError("EXTRA_TYPE_UNSUPPORTED", "correction entries carry no wicket");
    }
    if (w.kind === "lbw" && !p.lbwEnabled) {
      throw new EngineError("DISMISSAL_DISABLED", "LBW disabled in this profile (D-011)");
    }
    if ((w.kind === "handledBall" || w.kind === "obstructingField") && !p.lbwEnabled) {
      throw new EngineError("DISMISSAL_DISABLED", `${w.kind} not enabled in this profile`);
    }
    if (freeHitActive && !p.freeHitDismissals.includes(w.kind) && !NO_DISMISSAL.has(w.kind)) {
      throw new EngineError(
        "DISMISSAL_NOT_ALLOWED_ON_FREE_HIT",
        `${w.kind} not allowed on free hit`,
      );
    }
    if (w.outPlayerId !== d.strikerId && w.outPlayerId !== d.nonStrikerId) {
      throw new EngineError("BATSMAN_OUT", "dismissed player is not at the crease");
    }
    for (const f of w.fielderIds ?? []) {
      if (!bowlingXI.includes(f)) throw new EngineError("PLAYER_NOT_IN_XI", `fielder ${f}`);
    }
  }

  // ================= apply =================
  const legal = isLegalBall(d, p);
  const extraRuns = d.extras?.runs ?? 0;
  const penalty =
    d.extras?.type === "wide" ? p.wideRuns : d.extras?.type === "noBall" ? p.noBallRuns : 0;
  const totalRuns = d.runsOffBat + extraRuns;

  inn.runs += totalRuns;
  inn.deliveries.push(d);
  if (legal) inn.legalBalls += 1;
  if (d.extras) {
    if (d.extras.type === "wide") inn.extras.wides += extraRuns;
    else if (d.extras.type === "noBall") inn.extras.noBalls += extraRuns;
    else inn.extras.corrections += extraRuns;
  }

  // batsman figures — wides don't count as a ball faced
  let striker = inn.batsmen.find((b) => b.playerId === d.strikerId);
  if (!striker) {
    striker = { playerId: d.strikerId, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, retiredHurt: false };
    inn.batsmen.push(striker);
    inn.retiredHurtIds = inn.retiredHurtIds.filter((id) => id !== d.strikerId);
  }
  striker.runs += d.runsOffBat;
  // wides and manual corrections don't count as a ball faced
  if (d.extras?.type !== "wide" && d.extras?.type !== "correction") striker.balls += 1;
  if (d.runsOffBat === p.boundaryFour) striker.fours += 1;
  if (d.runsOffBat === p.boundarySix) striker.sixes += 1;

  let nonStriker = inn.batsmen.find((b) => b.playerId === d.nonStrikerId);
  if (!nonStriker) {
    nonStriker = { playerId: d.nonStrikerId, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, retiredHurt: false };
    inn.batsmen.push(nonStriker);
    inn.retiredHurtIds = inn.retiredHurtIds.filter((id) => id !== d.nonStrikerId);
  }

  // bowler figures — all extras debit the bowler (village convention)
  let bowlerS = inn.bowlers.find((b) => b.playerId === d.bowlerId);
  if (!bowlerS) {
    bowlerS = { playerId: d.bowlerId, legalBalls: 0, runs: 0, wickets: 0, wides: 0, noBalls: 0 };
    inn.bowlers.push(bowlerS);
  }
  if (legal) bowlerS.legalBalls += 1;
  if (d.extras?.type !== "correction") bowlerS.runs += totalRuns;
  if (d.extras?.type === "wide") bowlerS.wides += extraRuns;
  if (d.extras?.type === "noBall") bowlerS.noBalls += extraRuns;

  // partnership — correction entries don't add partnership balls
  const partnership = inn.partnerships[inn.partnerships.length - 1];
  if (partnership) {
    partnership.runs += totalRuns;
    if (d.extras?.type !== "correction") partnership.balls += 1;
  }

  // ---- wicket bookkeeping ----
  state.awaitingBatsman = false;
  if (w) {
    applyWicket(state, inn, d, w);
  }

  // ---- strike rotation (RULE-006) ----
  const rotationRuns = d.runsOffBat + Math.max(0, extraRuns - penalty);
  let swap = rotationRuns % 2 === 1;
  const overComplete = inn.legalBalls % p.ballsPerOver === 0 && legal;
  if (overComplete) {
    swap = !swap;
    inn.previousOverBowlerId = d.bowlerId;
  }
  if (w && !RETIRE_KINDS.has(w.kind) && w.outPlayerId === d.strikerId) {
    // dismissed striker's replacement takes strike unless crossed-on-catch
    // (profile toggle) — handled when new batsman is named on next delivery
  }
  inn.strikerId = swap ? d.nonStrikerId : d.strikerId;
  inn.nonStrikerId = swap ? d.strikerId : d.nonStrikerId;
  if (w) {
    if (w.outPlayerId === inn.strikerId) inn.strikerId = null;
    if (w.outPlayerId === inn.nonStrikerId) inn.nonStrikerId = null;
    // crossed on catch: replacement goes to non-striker end
    if (d.crossedOnWicket && p.crossOnWicket && w.outPlayerId === d.strikerId) {
      inn.strikerId = d.nonStrikerId;
      inn.nonStrikerId = null;
    }
    if (!RETIRE_KINDS.has(w.kind) || w.kind === "retiredHurt") {
      state.awaitingBatsman = true;
    }
  }
  state.awaitingBowler = overComplete;

  // ---- free hit derivation for next ball ----
  state.nextBallFreeHit =
    d.extras?.type === "noBall" && p.freeHitOnNoBall && !inn.complete;

  // ---- innings / match end (RULE-013) ----
  closeInningsIfEnded(state, inn);
  return state;
}

function applyWicket(state: MatchState, inn: InningsState, d: Delivery, w: Wicket): void {
  const batsman = inn.batsmen.find((b) => b.playerId === w.outPlayerId);
  if (batsman) {
    batsman.dismissal = w;
    if (w.kind === "retiredHurt") {
      batsman.retiredHurt = true;
      inn.retiredHurtIds.push(w.outPlayerId);
    } else {
      batsman.out = true;
      inn.dismissedIds.push(w.outPlayerId);
    }
  }
  const isRetiredHurt = w.kind === "retiredHurt";
  if (!isRetiredHurt) inn.wickets += 1;

  if (BOWLER_CREDIT_WICKETS.has(w.kind)) {
    const bowler = inn.bowlers.find((b) => b.playerId === d.bowlerId);
    if (bowler) bowler.wickets += 1;
  }

  const last = inn.partnerships[inn.partnerships.length - 1];
  if (last) last.closedBy = w.outPlayerId;
  inn.partnerships.push({ runs: 0, balls: 0 });
}
