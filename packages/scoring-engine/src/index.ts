/**
 * @apna11/scoring-engine — pure, dependency-free cricket scoring rules.
 *
 * Hard rule (KB-ENG-PRINCIPLES #4): this package has ZERO I/O — if it
 * imports Prisma, HTTP, Socket.IO, node builtins beyond types, or
 * node_modules, it is wrong. Domain logic lands in Epic 2 (RULE-*,
 * SCORE-* requirements).
 *
 * Clock is injected — Date.now() is forbidden in domain logic.
 */

export type RulesProfile = {
  ballsPerOver: number;
  oversPerInnings: number;
  playersPerSide: number;
  bowlerOverCap: number;
  wideRuns: number;
  wideRebowl: boolean;
  noBallRuns: number;
  noBallRebowl: boolean;
  freeHitOnNoBall: boolean;
  lbwEnabled: boolean;
  lastManBatting: boolean;
};

/** D-011/D-013 approved defaults — all tournament-configurable. */
export const DEFAULT_TENNIS_BALL_RULES: RulesProfile = {
  ballsPerOver: 6,
  oversPerInnings: 10,
  playersPerSide: 11,
  bowlerOverCap: 2,
  wideRuns: 1,
  wideRebowl: true,
  noBallRuns: 1,
  noBallRebowl: true,
  freeHitOnNoBall: true,
  lbwEnabled: false,
  lastManBatting: false,
};
