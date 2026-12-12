import { describe, it, expect } from "vitest";
import { applyDelivery } from "./engine";
import { previewUndo } from "./replay";
import { matchCard } from "./derive";
import { newMatch, ball, profile, ctx } from "./fixtures";

describe("probe: rotation on extras", () => {
  it("noBall + 1 run taken -> strike rotates (runs beyond penalty odd)", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { extras: { type: "noBall", runs: 2 } })); // 1 penalty + 1 taken
    expect(s.innings[0]?.strikerId).toBe("a2"); // rotated
  });

  it("noBall + penalty only -> no rotation", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { extras: { type: "noBall", runs: 1 } }));
    expect(s.innings[0]?.strikerId).toBe("a1");
  });

  it("wide + 1 extra taken -> rotates", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { extras: { type: "wide", runs: 2 } }));
    expect(s.innings[0]?.strikerId).toBe("a2");
  });
});

describe("probe: free hit across over-end", () => {
  it("noBall on last ball of over -> next over's first ball is free hit", () => {
    const p = profile({ oversPerInnings: 2, bowlerOverCap: 2 });
    let s = newMatch(p);
    for (let i = 1; i <= 6; i++) {
      s = applyDelivery(s, ball(0, i, i === 6 ? { extras: { type: "noBall", runs: 1 } } : {}));
    }
    expect(s.innings[0]?.legalBalls).toBe(5); // nb rebowled -> over not done
    expect(s.nextBallFreeHit).toBe(true);
    // the free hit ball, still over 0
    s = applyDelivery(s, ball(0, 6, { freeHit: true, runsOffBat: 4 }));
    expect(s.innings[0]?.legalBalls).toBe(6);
    expect(s.nextBallFreeHit).toBe(false);
  });
});

describe("probe: non-striker run out while running", () => {
  it("runs credited to correct batsman; correct end vacated", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { runsOffBat: 1 }));
    // a2 now on strike; run out a2 at danger end going for a run
    s = applyDelivery(
      s,
      ball(0, 2, {
        strikerId: "a2", nonStrikerId: "a1",
        wicket: { kind: "runOut", outPlayerId: "a2", fielderIds: ["b5"] },
      }),
    );
    expect(s.awaitingBatsman).toBe(true);
    s = applyDelivery(s, ball(0, 3, { strikerId: "a3", nonStrikerId: "a1" }));
    expect(s.innings[0]?.strikerId).toBe("a3");
  });
});

describe("probe: fall of wickets card", () => {
  it("FoW entry carries score, out player and the over it fell in", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { runsOffBat: 4 }));
    s = applyDelivery(s, ball(0, 2, { wicket: { kind: "caught", outPlayerId: "a1", fielderIds: ["b1"] } }));
    const fow = matchCard(s).innings[0]?.fallOfWickets;
    expect(fow).toEqual([{ score: 4, playerId: "a1", over: "1.2" }]);
  });

  it("dismissal text uses the fielder id token the API resolves to a name", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { wicket: { kind: "caught", outPlayerId: "a1", fielderIds: ["b5"] } }));
    expect(matchCard(s).innings[0]?.batsmen[0]?.dismissalText).toBe("c b5");
  });
});

describe("probe: validation negatives", () => {
  it("dismissed batsman cannot return (except retiredHurt)", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { wicket: { kind: "bowled", outPlayerId: "a1" } }));
    s = applyDelivery(s, ball(0, 2, { strikerId: "a3", nonStrikerId: "a2" }));
    // a1 dismissed — must not come back
    expect(() =>
      applyDelivery(s, ball(0, 3, { strikerId: "a1", nonStrikerId: "a2" })),
    ).toThrowError(/dismissed|out/i);
  });

  it("fielder not in bowling XI rejected", () => {
    expect(() =>
      applyDelivery(
        newMatch(),
        ball(0, 1, { wicket: { kind: "caught", outPlayerId: "a1", fielderIds: ["x9"] } }),
      ),
     ).toThrowError(/fielder/i);
  });

  it("player not in batting XI rejected as striker", () => {
    expect(() =>
      applyDelivery(newMatch(), ball(0, 1, { strikerId: "zzz" })),
    ).toThrowError(/not in|XI|striker/i);
  });

  it("over/ball sequence enforced", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1));
    expect(() => applyDelivery(s, ball(0, 3))).toThrowError(/expected over/i); // skipped ball 2
  });
});

describe("probe: super over chain (tie twice)", () => {
  it("second tied super over -> continues to another pair", () => {
    const p = profile({ oversPerInnings: 1, bowlerOverCap: 1 });
    let s = newMatch(p);
    for (let i = 1; i <= 6; i++) {
      const st = i % 2 === 1;
      s = applyDelivery(s, ball(0, i, { strikerId: st ? "a1" : "a2", nonStrikerId: st ? "a2" : "a1", runsOffBat: 1 }));
    }
    for (let i = 1; i <= 6; i++) {
      const st = i % 2 === 1;
      s = applyDelivery(s, ball(0, i, { innings: 2, strikerId: st ? "b1" : "b2", nonStrikerId: st ? "b2" : "b1", bowlerId: "a1", runsOffBat: 1 }));
    }
    expect(s.superOverPending).toBe(true);
    // super over 1: B 4 runs; A 4 runs -> tie again
    for (let i = 1; i <= 6; i++) {
      // 4 runs on ball 1 (even -> no rotation), dots after: b1 stays on strike
      s = applyDelivery(s, ball(0, i, { innings: 3, strikerId: "b1", nonStrikerId: "b2", bowlerId: "a2", runsOffBat: i === 1 ? 4 : 0 }));
    }
    expect(s.phase).toBe("inningsBreak");
    for (let i = 1; i <= 6; i++) {
      s = applyDelivery(s, ball(0, i, { innings: 4, strikerId: "a1", nonStrikerId: "a2", bowlerId: "b2", runsOffBat: i === 1 ? 4 : 0 }));
    }
    // still tied -> super over pending again, awaiting innings 5
    expect(s.phase).toBe("inningsBreak");
    expect(s.superOverPending).toBe(true);
  });
});

describe("probe: previewUndo edge + deep history", () => {
  it("undo depth > log length -> empty innings, not crash", () => {
    const log = [ball(0, 1, { runsOffBat: 2, idempotencyKey: "k1" })];
    const s = previewUndo(ctx(), profile(), log, 99);
    expect(s.innings[0]?.runs).toBe(0);
    expect(s.innings[0]?.legalBalls).toBe(0);
  });
});

describe("probe: scorecard honesty", () => {
  it("extras breakdown separates wides/noBalls/corrections on public card", () => {
    let s = newMatch();
    s = applyDelivery(s, ball(0, 1, { extras: { type: "wide", runs: 1 } }));
    s = applyDelivery(s, ball(0, 1, { extras: { type: "noBall", runs: 1 } }));
    s = applyDelivery(s, ball(0, 1, { freeHit: true, extras: { type: "correction", runs: 2 } }));
    const card = matchCard(s);
    const ex = card.innings[0]?.extras;
    expect(ex?.wides).toBe(1);
    expect(ex?.noBalls).toBe(1);
    expect(ex?.corrections).toBe(2);
    expect(ex?.total).toBe(4);
  });
});
