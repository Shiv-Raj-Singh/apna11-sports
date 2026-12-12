import { EngineError } from "./errors";
import { isLegalBall } from "./engine";
import type { Delivery, InningsState, MatchState, RulesProfile } from "./types";

const NO_DISMISSAL = new Set(["retiredHurt"]);

/**
 * All rule checks for one delivery — throws EngineError on violation.
 * Pure: reads state, never mutates. Called after innings transition,
 * before any scoring is applied.
 */
export function validateDelivery(
  state: MatchState,
  inn: InningsState,
  d: Delivery,
  p: RulesProfile,
): void {
  validateSequence(inn, d, p);
  const bowlingXI = validateParticipants(state, inn, d);
  validateBowler(inn, d, p);
  validateFreeHitFlag(state, d);
  validateWicket(inn, d, p, state.nextBallFreeHit, bowlingXI);
}

function validateSequence(inn: InningsState, d: Delivery, p: RulesProfile): void {
  const expectedOver = Math.floor(inn.legalBalls / p.ballsPerOver);
  const expectedBall = (inn.legalBalls % p.ballsPerOver) + 1;
  if (d.over !== expectedOver || d.ball !== expectedBall) {
    throw new EngineError(
      "BALL_SEQUENCE",
      `expected over ${expectedOver} ball ${expectedBall}, got ${d.over}.${d.ball}`,
    );
  }
}

function validateParticipants(
  state: MatchState,
  inn: InningsState,
  d: Delivery,
): string[] {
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
  return bowlingXI;
}

function validateBowler(inn: InningsState, d: Delivery, p: RulesProfile): void {
  const bowler = inn.bowlers.find((b) => b.playerId === d.bowlerId);
  const bowlerBalls = bowler?.legalBalls ?? 0;
  if (bowlerBalls + 1 > p.bowlerOverCap * p.ballsPerOver && isLegalBall(d, p)) {
    throw new EngineError("BOWLER_OVER_CAP", `${d.bowlerId} at ${p.bowlerOverCap} over cap`);
  }
  const atOverStart = inn.legalBalls % p.ballsPerOver === 0;
  if (p.noConsecutiveOvers && atOverStart && inn.previousOverBowlerId === d.bowlerId) {
    throw new EngineError("BOWLER_CONSECUTIVE", `${d.bowlerId} cannot bowl consecutive overs`);
  }
}

function validateFreeHitFlag(state: MatchState, d: Delivery): void {
  const freeHitActive = state.nextBallFreeHit;
  if ((d.freeHit ?? false) !== freeHitActive) {
    throw new EngineError(
      "FREE_HIT_FLAG_MISMATCH",
      `delivery.freeHit=${d.freeHit ?? false} but derived ${freeHitActive}`,
    );
  }
}

function validateWicket(
  inn: InningsState,
  d: Delivery,
  p: RulesProfile,
  freeHitActive: boolean,
  bowlingXI: string[],
): void {
  const w = d.wicket;
  if (!w) return;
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
    throw new EngineError("DISMISSAL_NOT_ALLOWED_ON_FREE_HIT", `${w.kind} not allowed on free hit`);
  }
  if (w.outPlayerId !== d.strikerId && w.outPlayerId !== d.nonStrikerId) {
    throw new EngineError("BATSMAN_OUT", "dismissed player is not at the crease");
  }
  for (const f of w.fielderIds ?? []) {
    if (!bowlingXI.includes(f)) throw new EngineError("PLAYER_NOT_IN_XI", `fielder ${f}`);
  }
}
