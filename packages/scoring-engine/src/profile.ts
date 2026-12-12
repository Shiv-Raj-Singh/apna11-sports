import type { RulesProfile } from "./types";

/** D-011/D-013 approved tennis-ball defaults — all tournament-configurable. */
export const DEFAULT_TENNIS_BALL_RULES: RulesProfile = {
  ballsPerOver: 6,
  oversPerInnings: 10,
  playersPerSide: 11,
  bowlerOverCap: 2, // ceil(10/5)
  wideRuns: 1,
  wideRebowl: true,
  noBallRuns: 1,
  noBallRebowl: true,
  freeHitOnNoBall: true,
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

/** Profile sanity checks — invalid config rejected at setup, not mid-match. */
export function validateProfile(p: RulesProfile): string[] {
  const errors: string[] = [];
  if (p.ballsPerOver < 1) errors.push("ballsPerOver must be >= 1");
  if (p.oversPerInnings < 1) errors.push("oversPerInnings must be >= 1");
  if (p.playersPerSide < 2) errors.push("playersPerSide must be >= 2");
  if (p.bowlerOverCap < 1) errors.push("bowlerOverCap must be >= 1");
  if (p.lastManBatting) errors.push("lastManBatting is a Future Enhancement (RULE-010) — not supported");
  if (p.minOversForResult !== null && p.minOversForResult > p.oversPerInnings)
    errors.push("minOversForResult exceeds oversPerInnings");
  return errors;
}
