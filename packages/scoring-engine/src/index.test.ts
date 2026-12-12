import { describe, it, expect } from "vitest";
import { DEFAULT_TENNIS_BALL_RULES } from "./index";

describe("scoring-engine scaffold (RULE-002 D-013 defaults)", () => {
  it("exports tennis-ball defaults: 6-ball overs, no LBW, free hit on", () => {
    expect(DEFAULT_TENNIS_BALL_RULES.ballsPerOver).toBe(6);
    expect(DEFAULT_TENNIS_BALL_RULES.lbwEnabled).toBe(false);
    expect(DEFAULT_TENNIS_BALL_RULES.freeHitOnNoBall).toBe(true);
    expect(DEFAULT_TENNIS_BALL_RULES.noBallRuns).toBe(1);
  });
});
