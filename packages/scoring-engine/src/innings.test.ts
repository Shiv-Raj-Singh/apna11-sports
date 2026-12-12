import { describe, it, expect } from "vitest";
import { applyDelivery } from "./engine";
import { replayMatch, previewUndo } from "./replay";
import { matchCard } from "./derive";
import { newMatch, ball, profile, ctx, TEAM_A, TEAM_B } from "./fixtures";

const pShort = profile({ oversPerInnings: 1, bowlerOverCap: 1 });

describe("SCORE-006 innings management + MATCH-006 result", () => {
  it("overs complete -> innings break -> chase with target -> win by runs", () => {
    let s = newMatch(pShort);
    for (let i = 1; i <= 6; i++) s = applyDelivery(s, ball(0, i, { runsOffBat: 2 }));
    expect(s.phase).toBe("inningsBreak");
    expect(s.innings[0]?.runs).toBe(12);

    // 2nd innings: B chases 13, 1 run per ball alternating strike, last ball dot
    for (let i = 1; i <= 6; i++) {
      const onStrike = i % 2 === 1;
      s = applyDelivery(
        s,
        ball(0, i, {
          innings: 2,
          strikerId: onStrike ? "b1" : "b2",
          nonStrikerId: onStrike ? "b2" : "b1",
          bowlerId: "a1",
          runsOffBat: i === 6 ? 0 : 1,
        }),
      );
    }
    expect(s.phase).toBe("completed");
    expect(s.result?.type).toBe("winRuns");
    expect(s.result?.winnerId).toBe(TEAM_A);
    expect(s.result?.margin).toBe(7); // 12 - 5
  });

  it("successful chase -> win by wickets, target reached early", () => {
    let s = newMatch(pShort);
    for (let i = 1; i <= 6; i++) {
      const onStrike = i % 2 === 1;
      s = applyDelivery(s, ball(0, i, { strikerId: onStrike ? "a1" : "a2", nonStrikerId: onStrike ? "a2" : "a1", runsOffBat: 1 }));
    }
    // target 7; B hits a 6 then a 1 -> reaches target on ball 2
    s = applyDelivery(s, ball(0, 1, { innings: 2, strikerId: "b1", nonStrikerId: "b2", bowlerId: "a1", runsOffBat: 6 }));
    s = applyDelivery(s, ball(0, 2, { innings: 2, strikerId: "b1", nonStrikerId: "b2", bowlerId: "a1", runsOffBat: 1 }));
    expect(s.phase).toBe("completed");
    expect(s.result?.type).toBe("winWickets");
    expect(s.result?.winnerId).toBe(TEAM_B);
    expect(s.result?.margin).toBe(10); // 10 wickets left
  });

  it("tie -> super over pending (RULE-008)", () => {
    let s = newMatch(pShort); // superOverEnabled in defaults
    for (let i = 1; i <= 6; i++) {
      const onStrike = i % 2 === 1;
      s = applyDelivery(s, ball(0, i, { strikerId: onStrike ? "a1" : "a2", nonStrikerId: onStrike ? "a2" : "a1", runsOffBat: 1 }));
    }
    for (let i = 1; i <= 6; i++) {
      const onStrike = i % 2 === 1;
      s = applyDelivery(s, ball(0, i, { innings: 2, strikerId: onStrike ? "b1" : "b2", nonStrikerId: onStrike ? "b2" : "b1", bowlerId: "a1", runsOffBat: 1 }));
    }
    expect(s.superOverPending).toBe(true);
    expect(s.phase).toBe("inningsBreak");
    // super over: B bats first (chasing side), 1 over, 2 wickets
    s = applyDelivery(s, ball(0, 1, { innings: 3, strikerId: "b1", nonStrikerId: "b2", bowlerId: "a1", runsOffBat: 6 }));
    for (let i = 2; i <= 6; i++) s = applyDelivery(s, ball(0, i, { innings: 3, strikerId: "b1", nonStrikerId: "b2", bowlerId: "a1" }));
    expect(s.phase).toBe("inningsBreak"); // first of pair done
    s = applyDelivery(s, ball(0, 1, { innings: 4, strikerId: "a1", nonStrikerId: "a2", bowlerId: "b1", runsOffBat: 4 }));
    for (let i = 2; i <= 6; i++) s = applyDelivery(s, ball(0, i, { innings: 4, strikerId: "a1", nonStrikerId: "a2", bowlerId: "b1" }));
    expect(s.phase).toBe("completed");
    expect(s.result?.winnerId).toBe(TEAM_B);
  });
});

describe("SCORE-009 undo via reversal", () => {
  it("D1..D3 undo x2 == replay of D1 (spec AC)", () => {
    const p = pShort;
    const log = [
      ball(0, 1, { runsOffBat: 1, idempotencyKey: "k1" }),
      ball(0, 2, { runsOffBat: 2, strikerId: "a2", nonStrikerId: "a1", idempotencyKey: "k2" }),
      ball(0, 3, { runsOffBat: 4, strikerId: "a2", nonStrikerId: "a1", idempotencyKey: "k3" }),
    ];
    const undone = log.map((d, i) => (i >= 1 ? { ...d, undoneBy: "rev-1" } : d));
    const s = replayMatch(ctx(), p, undone);
    expect(s.innings[0]?.runs).toBe(1);
    expect(s.innings[0]?.legalBalls).toBe(1);
    // previewUndo agrees
    const preview = previewUndo(ctx(), p, log, 2);
    expect(preview.innings[0]?.runs).toBe(1);
  });
});

describe("replay determinism (design contract)", () => {
  it("same log twice -> identical state", () => {
    const log = [ball(0, 1, { runsOffBat: 4 }), ball(0, 2, { runsOffBat: 1 })];
    const a = replayMatch(ctx(), pShort, log);
    const b = replayMatch(ctx(), pShort, log);
    expect(a).toEqual(b);
  });
});

describe("matchCard derivation", () => {
  it("public card shows overs format, run rate, required rate", () => {
    let s = newMatch(pShort);
    for (let i = 1; i <= 3; i++) s = applyDelivery(s, ball(0, i, { runsOffBat: 2 }));
    const card = matchCard(s);
    expect(card.innings[0]?.overs).toBe("0.3");
    expect(card.innings[0]?.runs).toBe(6);
    expect(card.innings[0]?.runRate).toBe(12);
    expect(card.innings[0]?.batsmen[0]?.runs).toBe(6);
  });
});
