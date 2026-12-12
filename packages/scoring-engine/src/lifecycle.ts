import { EngineError } from "./errors";
import type { InningsState, MatchState, RulesProfile } from "./types";

export function oversLimit(inningsIndex: number, p: RulesProfile): number {
  return inningsIndex >= 2 ? p.superOverOvers : p.oversPerInnings;
}

export function wicketsLimit(inningsIndex: number, p: RulesProfile): number {
  return inningsIndex >= 2 ? p.superOverWickets : p.playersPerSide - 1;
}


/** New innings after a break — exported for engine.ts only. */
export function newInnings(battingTeamId: string, bowlingTeamId: string): InningsState {
  return {
    battingTeamId, bowlingTeamId, runs: 0, wickets: 0, legalBalls: 0,
    deliveries: [], batsmen: [], bowlers: [],
    extras: { wides: 0, noBalls: 0, corrections: 0 },
    partnerships: [{ runs: 0, balls: 0 }],
    strikerId: null, nonStrikerId: null, dismissedIds: [], retiredHurtIds: [],
    previousOverBowlerId: null, target: null, complete: false, endReason: null,
  };
}

export function openNextInnings(state: MatchState): InningsState {
  const p = state.profile;
  const idx = state.innings.length;
  const prev = state.innings[idx - 1];
  if (!prev) throw new EngineError("INNINGS_CLOSED", "no innings to follow");
  // innings 1: sides swap (chase). Super overs (idx>=2): the side that
  // batted SECOND in the previous pair bats first — even idx repeats the
  // previous batting side, odd idx swaps (RULE-008).
  const inn =
    idx >= 2 && idx % 2 === 0
      ? newInnings(prev.battingTeamId, prev.bowlingTeamId)
      : newInnings(prev.bowlingTeamId, prev.battingTeamId);
  if (idx === 1) inn.target = prev.runs + 1;
  state.innings.push(inn);
  state.currentInnings = idx;
  if (idx >= 2 && p.superOverEnabled) {
    inn.target = null; // winner decided on runs comparison at end
  }
  return inn;
}

export function closeInningsIfEnded(state: MatchState, inn: InningsState): void {
  const p = state.profile;
  const idx = state.currentInnings;
  const maxBalls = oversLimit(idx, p) * p.ballsPerOver;
  const maxWickets = wicketsLimit(idx, p);

  const oversDone = inn.legalBalls >= maxBalls;
  const allOut = inn.wickets >= maxWickets;
  const targetHit = inn.target !== null && inn.runs >= inn.target;

  if (!oversDone && !allOut && !targetHit) return;

  inn.complete = true;
  inn.endReason = targetHit ? "targetReached" : allOut ? "allOut" : "oversComplete";
  state.nextBallFreeHit = false;
  state.awaitingBatsman = false;
  state.awaitingBowler = false;

  const lastIdx = state.innings.length - 1;
  const scheduledDone = p.superOverEnabled ? (idx >= 1 && state.innings.length >= 2) : idx >= 1;
  if (idx === 0) {
    state.phase = "inningsBreak";
    return;
  }
  if (idx === 1) {
    resolveSecondInningsEnd(state, scheduledDone);
    return;
  }
  // super-over chain (idx >= 2): compare pair totals
  resolveSuperOver(state, lastIdx);
}

function resolveSecondInningsEnd(state: MatchState, scheduledDone: boolean): void {
  void scheduledDone;
  const [first, chase] = [state.innings[0], state.innings[1]];
  if (!first || !chase) return;
  if (chase.runs > first.runs) {
    const wicketsLeft = state.profile.playersPerSide - 1 - chase.wickets;
    state.result = { type: "winWickets", winnerId: chase.battingTeamId, margin: wicketsLeft };
    state.phase = "completed";
  } else if (chase.runs === first.runs) {
    if (state.profile.superOverEnabled) {
      state.superOverPending = true;
      state.phase = "inningsBreak"; // super over played as innings 3+
    } else {
      state.result = { type: "tie" };
      state.phase = "tied";
    }
  } else {
    state.result = {
      type: "winRuns",
      winnerId: first.battingTeamId,
      margin: first.runs - chase.runs,
    };
    state.phase = "completed";
  }
}

function resolveSuperOver(state: MatchState, lastIdx: number): void {
  // pairs of super-over innings: (2,3), (4,5)...
  const bat = state.innings[lastIdx];
  if (!bat) return;
  // super-over innings come in pairs: (2,3), (4,5)... resolve only
  // after the SECOND innings of a pair (odd index).
  if (lastIdx % 2 === 0) {
    state.phase = "inningsBreak";
    return;
  }
  const bowl = state.innings[lastIdx - 1];
  if (!bowl) return;
  const a = bowl.runs; // side batting first in this super-over pair
  const b = bat.runs;
  if (a !== b) {
    state.result = {
      type: "winRuns",
      winnerId: a > b ? bowl.battingTeamId : bat.battingTeamId,
      margin: Math.abs(a - b),
    };
    state.phase = "completed";
    state.superOverPending = false;
  } else {
    state.superOverPending = true;
    state.phase = "inningsBreak";
  }
}
