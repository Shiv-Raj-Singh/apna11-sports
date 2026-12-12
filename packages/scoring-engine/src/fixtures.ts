import { DEFAULT_TENNIS_BALL_RULES } from "./profile";
import type { Delivery, MatchContext, RulesProfile } from "./types";
import { createMatch } from "./engine";

export const TEAM_A = "team-a";
export const TEAM_B = "team-b";
export const XI_A = Array.from({ length: 11 }, (_, i) => `a${i + 1}`);
export const XI_B = Array.from({ length: 11 }, (_, i) => `b${i + 1}`);

export const ctx = (decision: "bat" | "field" = "bat", winner = TEAM_A): MatchContext => ({
  teamAId: TEAM_A,
  teamBId: TEAM_B,
  lineups: { [TEAM_A]: XI_A, [TEAM_B]: XI_B },
  toss: { winnerId: winner, decision },
});

export const newMatch = (profile: RulesProfile = DEFAULT_TENNIS_BALL_RULES) =>
  createMatch(ctx(), profile);

let seq = 0;
export const ball = (over: number, b: number, partial: Partial<Delivery> = {}): Delivery => ({
  innings: 1,
  over,
  ball: b,
  strikerId: "a1",
  nonStrikerId: "a2",
  bowlerId: "b1",
  runsOffBat: 0,
  idempotencyKey: `m/1/${seq++}`,
  ...partial,
});

export const profile = (over: Partial<RulesProfile> = {}): RulesProfile => ({
  ...DEFAULT_TENNIS_BALL_RULES,
  ...over,
});
