import { describe, it, expect } from "vitest";
import { applyDelivery } from "./engine";
import { EngineError } from "./errors";
import { newMatch, ball, profile } from "./fixtures";

describe("RULE-003/004 runs & extras", () => {
  it("counts bat runs; wide adds 1 + no legal ball", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { runsOffBat: 4 }));
    expect(s.innings[0]?.runs).toBe(4);
    s = applyDelivery(s, ball(0, 2, { extras: { type: "wide", runs: 1 } }));
    const inn = s.innings[0];
    expect(inn?.runs).toBe(5);
    expect(inn?.legalBalls).toBe(1); // wide rebowled
    expect(inn?.extras.wides).toBe(1);
  });

  it("correction extras credit team, not batsman/bowler, no ball (D-011/D-014)", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { runsOffBat: 2 }));
    s = applyDelivery(
      s,
      ball(0, 2, { extras: { type: "correction", runs: 3 } }),
    );
    const inn = s.innings[0];
    expect(inn?.runs).toBe(5);
    expect(inn?.extras.corrections).toBe(3);
    expect(inn?.legalBalls).toBe(1);
    expect(inn?.batsmen[0]?.runs).toBe(2); // not batsman credit
    expect(inn?.batsmen[0]?.balls).toBe(1);
    expect(inn?.bowlers[0]?.runs).toBe(2); // not bowler debit
  });

  it("no-ball: +1, rebowled, flags next delivery free hit", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { extras: { type: "noBall", runs: 1 } }));
    expect(s.innings[0]?.legalBalls).toBe(0);
    expect(s.nextBallFreeHit).toBe(true);
    // the free-hit delivery must carry freeHit: true
    s = applyDelivery(s, ball(0, 1, { runsOffBat: 4, freeHit: true }));
    expect(s.innings[0]?.runs).toBe(5);
    expect(s.nextBallFreeHit).toBe(false);
  });

  it("rejects mismatched freeHit flag", () => {
    const s = newMatch();
    expect(() => applyDelivery(s, ball(0, 1, { freeHit: true }))).toThrow(EngineError);
  });
});

describe("RULE-006 strike rotation", () => {
  it("odd runs rotate strike; even don't; over end rotates", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { runsOffBat: 1 }));
    expect(s.innings[0]?.strikerId).toBe("a2");
    s = applyDelivery(s, ball(0, 2, { strikerId: "a2", nonStrikerId: "a1", runsOffBat: 2 }));
    expect(s.innings[0]?.strikerId).toBe("a2");
    // complete the over: 4 more balls, striker a2 then swaps at over end
    s = applyDelivery(s, ball(0, 3, { strikerId: "a2", nonStrikerId: "a1" }));
    s = applyDelivery(s, ball(0, 4, { strikerId: "a2", nonStrikerId: "a1" }));
    s = applyDelivery(s, ball(0, 5, { strikerId: "a2", nonStrikerId: "a1" }));
    s = applyDelivery(s, ball(0, 6, { strikerId: "a2", nonStrikerId: "a1" }));
    expect(s.innings[0]?.legalBalls).toBe(6);
    expect(s.innings[0]?.strikerId).toBe("a1"); // over-end rotation
  });
});

describe("RULE-012 bowling constraints", () => {
  it("rejects bowler over cap at selection", () => {
    let s = newMatch(profile({ oversPerInnings: 4, bowlerOverCap: 1 }));
    for (let i = 1; i <= 6; i++) s = applyDelivery(s, ball(0, i));
    // over-end rotation: a2 now on strike
    expect(() =>
      applyDelivery(s, ball(1, 1, { bowlerId: "b2", strikerId: "a2", nonStrikerId: "a1" })),
    ).not.toThrow();
    s = applyDelivery(s, ball(1, 1, { bowlerId: "b2", strikerId: "a2", nonStrikerId: "a1" }));
    // b2 bowls a 2nd legal ball of same over -> cap of 1 over reached already?
    // b2 has 1 legal ball; cap = 6 -> allowed. Force cap-hit instead:
    s = applyDelivery(s, ball(1, 2, { bowlerId: "b2", strikerId: "a2", nonStrikerId: "a1" }));
    s = applyDelivery(s, ball(1, 3, { bowlerId: "b2", strikerId: "a2", nonStrikerId: "a1" }));
    s = applyDelivery(s, ball(1, 4, { bowlerId: "b2", strikerId: "a2", nonStrikerId: "a1" }));
    s = applyDelivery(s, ball(1, 5, { bowlerId: "b2", strikerId: "a2", nonStrikerId: "a1" }));
    s = applyDelivery(s, ball(1, 6, { bowlerId: "b2", strikerId: "a2", nonStrikerId: "a1" }));
    // b2 has now bowled 1 full over = cap. Next over must reject them.
    expect(() =>
      applyDelivery(s, ball(2, 1, { bowlerId: "b2", strikerId: "a1", nonStrikerId: "a2" })),
    ).toThrowError(/cap/i);
  });

  it("rejects consecutive overs by same bowler", () => {
    let s = newMatch(profile({ bowlerOverCap: 5 }));
    for (let i = 1; i <= 6; i++) s = applyDelivery(s, ball(0, i, { bowlerId: "b1" }));
    // over-end rotation put a2 on strike
    expect(() =>
      applyDelivery(s, ball(1, 1, { bowlerId: "b1", strikerId: "a2", nonStrikerId: "a1" })),
    ).toThrowError(/consecutive/i);
  });
});

describe("RULE-005 wickets", () => {
  it("bowled: batsman out, bowler credited, replacement takes strike", () => {
    let s = newMatch();
    s = applyDelivery(
      s,
      ball(0, 1, { wicket: { kind: "bowled", outPlayerId: "a1" } }),
    );
    const inn = s.innings[0];
    expect(inn?.wickets).toBe(1);
    expect(inn?.batsmen[0]?.out).toBe(true);
    expect(inn?.bowlers[0]?.wickets).toBe(1);
    expect(s.awaitingBatsman).toBe(true);
    s = applyDelivery(s, ball(0, 2, { strikerId: "a3", nonStrikerId: "a2" }));
    expect(s.innings[0]?.strikerId).toBe("a3");
  });

  it("run out of non-striker clears that end", () => {
    let s = newMatch();
    s = applyDelivery(
      s,
      ball(0, 1, { runsOffBat: 1, wicket: { kind: "runOut", outPlayerId: "a2", fielderIds: ["b3"] } }),
    );
    // 1 run rotates strike; the run-out batsman was the non-striker,
    // a1 crossed to non-striker end; new batsman a3 takes strike
    expect(s.awaitingBatsman).toBe(true);
    s = applyDelivery(s, ball(0, 2, { strikerId: "a3", nonStrikerId: "a1" }));
    expect(s.innings[0]?.strikerId).toBe("a3");
    expect(s.innings[0]?.nonStrikerId).toBe("a1");
  });

  it("LBW rejected when disabled, accepted when enabled", () => {
    expect(() =>
      applyDelivery(newMatch(), ball(0, 1, { wicket: { kind: "lbw", outPlayerId: "a1" } })),
    ).toThrowError(/disabled/i);
    const s = applyDelivery(
      newMatch(profile({ lbwEnabled: true })),
      ball(0, 1, { wicket: { kind: "lbw", outPlayerId: "a1" } }),
    );
    expect(s.innings[0]?.wickets).toBe(1);
  });
});
