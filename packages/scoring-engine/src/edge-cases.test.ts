import { describe, it, expect } from "vitest";
import { applyDelivery } from "./engine";
import { newMatch, ball, profile } from "./fixtures";

// The spec's "rule-interaction edge cases" (SPEC-RULES) as executable tests.

describe("edge: no-ball + run out on free hit", () => {
  it("run out IS legal on a free hit; completed runs credited", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { extras: { type: "noBall", runs: 1 } }));
    s = applyDelivery(
      s,
      ball(0, 1, {
        runsOffBat: 1,
        freeHit: true,
        wicket: { kind: "runOut", outPlayerId: "a1", fielderIds: ["b2"] },
      }),
    );
    const inn = s.innings[0];
    expect(inn?.wickets).toBe(1);
    expect(inn?.runs).toBe(2); // 1 nb + 1 run
    expect(inn?.bowlers[0]?.wickets).toBe(0); // run out = no bowler credit
  });

  it("bowled is REJECTED on a free hit", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { extras: { type: "noBall", runs: 1 } }));
    expect(() =>
      applyDelivery(
        s,
        ball(0, 1, { freeHit: true, wicket: { kind: "bowled", outPlayerId: "a1" } }),
      ),
    ).toThrowError(/free hit/i);
  });
});

describe("edge: wide + stumping", () => {
  it("stumped off a wide: wicket AND wide both count", () => {
    let s = newMatch();
    s = applyDelivery(
      s,
      ball(0, 1, {
        extras: { type: "wide", runs: 1 },
        wicket: { kind: "stumped", outPlayerId: "a1", fielderIds: ["b11"] },
      }),
    );
    const inn = s.innings[0];
    expect(inn?.wickets).toBe(1);
    expect(inn?.extras.wides).toBe(1);
    expect(inn?.runs).toBe(1);
    expect(inn?.bowlers[0]?.wickets).toBe(1); // stumped credits bowler
  });
});

describe("edge: last ball, 6 needed, wide bowled", () => {
  it("wide on final ball doesn't count; same striker continues", () => {
    const p = profile({ oversPerInnings: 1, bowlerOverCap: 1 });
    let s = newMatch(p);
    // 5 balls, 8 runs scored, 1 wicket — need 7 off last ball? Use scenario:
    for (let i = 1; i <= 5; i++) s = applyDelivery(s, ball(0, i, { runsOffBat: i === 5 ? 0 : 2 }));
    const before = s.innings[0];
    expect(before?.legalBalls).toBe(5);
    // wide on last ball — delivery doesn't count
    s = applyDelivery(s, ball(0, 6, { extras: { type: "wide", runs: 1 } }));
    const inn = s.innings[0];
    expect(inn?.legalBalls).toBe(5);
    expect(inn?.strikerId).toBe("a1"); // unchanged
    expect(inn?.complete).toBe(false);
  });
});

describe("edge: retired hurt returning", () => {
  it("retired hurt may return at fall of next wicket", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { wicket: { kind: "retiredHurt", outPlayerId: "a1" } }));
    expect(s.innings[0]?.wickets).toBe(0); // retired hurt is not a wicket
    s = applyDelivery(s, ball(0, 2, { strikerId: "a3", nonStrikerId: "a2" }));
    s = applyDelivery(
      s,
      ball(0, 3, { strikerId: "a3", nonStrikerId: "a2", wicket: { kind: "bowled", outPlayerId: "a3" } }),
    );
    // a1 returns as next striker
    s = applyDelivery(s, ball(0, 4, { strikerId: "a1", nonStrikerId: "a2" }));
    expect(s.innings[0]?.strikerId).toBe("a1");
  });
});

describe("edge: run out mid-pitch on boundary attempt", () => {
  it("completed runs before the wicket are credited", () => {
    let s = newMatch();
    s = applyDelivery(
      s,
      ball(0, 1, {
        runsOffBat: 2, // 2 completed, run out going for 3rd
        wicket: { kind: "runOut", outPlayerId: "a1", fielderIds: ["b4"] },
      }),
    );
    expect(s.innings[0]?.batsmen[0]?.runs).toBe(2);
    expect(s.innings[0]?.wickets).toBe(1);
  });
});

describe("edge: last-man + rotation nonsense rejected", () => {
  it("all-out is terminal with lastManBatting off (RULE-010)", () => {
    const p = profile({ playersPerSide: 3, oversPerInnings: 1 });
    let s = newMatch(p);
    // 3-player side: 2 wickets = all out
    s = applyDelivery(s, ball(0, 1, { strikerId: "a1", nonStrikerId: "a2", wicket: { kind: "bowled", outPlayerId: "a1" } }));
    s = applyDelivery(s, ball(0, 2, { strikerId: "a3", nonStrikerId: "a2", wicket: { kind: "bowled", outPlayerId: "a3" } }));
    const inn = s.innings[0];
    expect(inn?.complete).toBe(true);
    expect(inn?.endReason).toBe("allOut");
    expect(s.phase).toBe("inningsBreak");
  });
});
