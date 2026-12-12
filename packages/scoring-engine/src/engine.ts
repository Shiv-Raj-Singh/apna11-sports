import { EngineError } from "./errors";
import { closeInningsIfEnded, newInnings, openNextInnings } from "./lifecycle";
import { validateDelivery } from "./validate";
import type {
  BatsmanScore,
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
const RETIRE_KINDS = new Set(["retiredHurt", "retiredOut"]);

export function isLegalBall(d: Delivery, p: RulesProfile): boolean {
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

  validateDelivery(state, inn, d, p);

  // ================= apply =================
  const w = d.wicket;
  const legal = isLegalBall(d, p);
  const extraRuns = d.extras?.runs ?? 0;
  const penalty =
    d.extras?.type === "wide" ? p.wideRuns : d.extras?.type === "noBall" ? p.noBallRuns : 0;
  const totalRuns = d.runsOffBat + extraRuns;

  applyScoring(inn, d, p, legal, extraRuns, totalRuns);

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
  inn.strikerId = swap ? d.nonStrikerId : d.strikerId;
  inn.nonStrikerId = swap ? d.strikerId : d.nonStrikerId;
  if (w) resolveCreaseAfterWicket(state, inn, d, w);
  state.awaitingBowler = overComplete;

  // ---- free hit derivation for next ball ----
  state.nextBallFreeHit =
    d.extras?.type === "noBall" && p.freeHitOnNoBall && !inn.complete;

  // ---- innings / match end (RULE-013) ----
  closeInningsIfEnded(state, inn);
  return state;
}


/** Record runs/extras/figures for a validated delivery (mutates inn). */
function applyScoring(
  inn: InningsState,
  d: Delivery,
  p: RulesProfile,
  legal: boolean,
  extraRuns: number,
  totalRuns: number,
): void {
  inn.runs += totalRuns;
  inn.deliveries.push(d);
  if (legal) inn.legalBalls += 1;
  if (d.extras) {
    if (d.extras.type === "wide") inn.extras.wides += extraRuns;
    else if (d.extras.type === "noBall") inn.extras.noBalls += extraRuns;
    else inn.extras.corrections += extraRuns;
  }

  // batsman figures — wides/corrections don't count as a ball faced
  const striker = getOrCreateBatsman(inn, d.strikerId);
  striker.runs += d.runsOffBat;
  if (d.extras?.type !== "wide" && d.extras?.type !== "correction") striker.balls += 1;
  if (d.runsOffBat === p.boundaryFour) striker.fours += 1;
  if (d.runsOffBat === p.boundarySix) striker.sixes += 1;
  getOrCreateBatsman(inn, d.nonStrikerId);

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
}

function getOrCreateBatsman(inn: InningsState, playerId: string): BatsmanScore {
  let b = inn.batsmen.find((x) => x.playerId === playerId);
  if (!b) {
    b = { playerId, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, retiredHurt: false };
    inn.batsmen.push(b);
    inn.retiredHurtIds = inn.retiredHurtIds.filter((id) => id !== playerId);
  }
  return b;
}

/**
 * Clear the dismissed batsman's crease slot; crossed-on-catch (profile
 * toggle) sends the replacement to the non-striker end instead.
 */
function resolveCreaseAfterWicket(
  state: MatchState,
  inn: InningsState,
  d: Delivery,
  w: Wicket,
): void {
  if (w.outPlayerId === inn.strikerId) inn.strikerId = null;
  if (w.outPlayerId === inn.nonStrikerId) inn.nonStrikerId = null;
  if (d.crossedOnWicket && state.profile.crossOnWicket && w.outPlayerId === d.strikerId) {
    inn.strikerId = d.nonStrikerId;
    inn.nonStrikerId = null;
  }
  if (!RETIRE_KINDS.has(w.kind) || w.kind === "retiredHurt") {
    state.awaitingBatsman = true;
  }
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
