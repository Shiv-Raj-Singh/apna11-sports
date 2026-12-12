import { describe, expect, it } from "vitest";
import { detectConflicts, hybrid, knockoutBracket, roundRobin, schedule } from "./generator";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

describe("roundRobin (FIXTURE-001/002)", () => {
  it("6 teams -> 15 matches, each plays 5, no self-pair, all pairs once", () => {
    const fx = roundRobin(ids(6));
    expect(fx).toHaveLength(15);
    const count = new Map<string, number>();
    const pairs = new Set<string>();
    for (const f of fx) {
      const a = (f.a as { teamId: string }).teamId, b = (f.b as { teamId: string }).teamId;
      expect(a).not.toBe(b);
      const key = [a, b].sort().join("|");
      expect(pairs.has(key)).toBe(false);
      pairs.add(key);
      count.set(a, (count.get(a) ?? 0) + 1);
      count.set(b, (count.get(b) ?? 0) + 1);
    }
    for (const t of ids(6)) expect(count.get(t)).toBe(5);
  });

  it("odd count (5 teams) -> 10 matches, each plays 4 (bye rotated out)", () => {
    const fx = roundRobin(ids(5));
    expect(fx).toHaveLength(10);
    const count = new Map<string, number>();
    for (const f of fx) {
      for (const s of [f.a, f.b]) {
        const t = (s as { teamId: string }).teamId;
        count.set(t, (count.get(t) ?? 0) + 1);
      }
    }
    for (const t of ids(5)) expect(count.get(t)).toBe(4);
  });
});

describe("knockoutBracket (FIXTURE-001)", () => {
  it("8 seeds -> 7 matches, all references resolvable", () => {
    const fx = knockoutBracket(ids(8));
    expect(fx).toHaveLength(7);
    expect(fx.at(-1)!.stageLabel).toBe("Final");
    expect(fx.filter((f) => f.stageLabel.startsWith("Semi Final"))).toHaveLength(2);
    expect(fx.filter((f) => f.stageLabel.startsWith("Quarter Final"))).toHaveLength(4);
    for (const f of fx) {
      for (const s of [f.a, f.b]) {
        if (s.kind === "winner" || s.kind === "loser") expect(s.matchIndex).toBeLessThan(fx.indexOf(f));
      }
    }
  });

  it("6 seeds -> 2 byes to top seeds; total 5 matches", () => {
    const fx = knockoutBracket(ids(6));
    expect(fx).toHaveLength(5); // 2 play-in + 2 semis + final
    const r1 = fx.filter((f) => f.round === 1);
    expect(r1).toHaveLength(2);
    // top 2 seeds skip round 1
    const r1Teams = r1.flatMap((f) => [(f.a as { teamId: string }).teamId, (f.b as { teamId: string }).teamId]);
    expect(r1Teams).not.toContain("t1");
    expect(r1Teams).not.toContain("t2");
    // byed seeds appear as entrants in round 2
    const r2a = fx.find((f) => f.round === 2)!;
    expect((r2a.a as { teamId: string }).teamId).toBe("t1");
  });

  it("odd counts (3/5/7/9): n-1 matches, forward-only refs, no dead ends", () => {
    for (const n of [3, 5, 7, 9]) {
      const fx = knockoutBracket(ids(n));
      expect(fx, `n=${n}`).toHaveLength(n - 1);
      const consumed = new Set<number>();
      fx.forEach((f, i) => {
        for (const s of [f.a, f.b]) {
          if (s.kind === "winner" || s.kind === "loser") {
            expect(s.matchIndex, `n=${n} fixture ${i}`).toBeLessThan(i);
            expect(s.matchIndex).toBeGreaterThanOrEqual(0);
            consumed.add(s.matchIndex);
          }
        }
      });
      const deadEnds = fx.map((_, i) => i).filter((i) => !consumed.has(i) && i !== fx.length - 1);
      expect(deadEnds, `n=${n} dead ends`).toHaveLength(0);
      const r1Teams = fx
        .filter((f) => f.round === 1)
        .flatMap((f) => [f.a, f.b].map((s) => (s as { teamId?: string }).teamId).filter(Boolean));
      expect(new Set(r1Teams).size).toBe(r1Teams.length); // no team twice in round 1
    }
  });

  it("2 seeds -> single Final", () => {
    const fx = knockoutBracket(ids(2));
    expect(fx).toHaveLength(1);
    expect(fx[0]!.stageLabel).toBe("Final");
  });
});

describe("hybrid (FIXTURE-001)", () => {
  it("4 teams + top-2 playoff -> 6 league + 1 final, index offsets correct", () => {
    const fx = hybrid(ids(4), 2);
    expect(fx.filter((f) => f.stage === "league")).toHaveLength(6);
    const final = fx.at(-1)!;
    expect(final.stageLabel).toBe("Final");
    expect(final.a).toEqual({ kind: "seed", rank: 1 }); // top-2 seeds resolved from table post-league
    expect(final.b).toEqual({ kind: "seed", rank: 2 });
  });
});

describe("schedule + detectConflicts (FIXTURE-004/006)", () => {
  it("assigns day/venue/slot; placeholders stay unscheduled", () => {
    const fx = schedule(hybrid(ids(4), 2), {
      startDate: new Date("2026-12-20T00:00:00Z"),
      matchesPerDay: 2,
      venueIds: ["v1", "v2"],
      matchDurationMinutes: 90,
    });
    const concrete = fx.filter((f) => f.startsAt);
    expect(concrete).toHaveLength(6);
    expect(new Set(concrete.map((f) => f.venueId)).size).toBe(2);
    const days = new Set(concrete.map((f) => f.startsAt!.toISOString().slice(0, 10)));
    expect(days.size).toBe(3); // 6 matches / 2 per day
    expect(fx.find((f) => !f.startsAt)).toBeTruthy(); // the final is a seed-placeholder
  });

  it("flags same-team same-day and venue overlap as warnings", () => {
    const t = new Date("2026-12-20T10:00:00Z");
    const conflicts = detectConflicts(
      [
        { id: "m1", teamAId: "A", teamBId: "B", venueId: "v1", startsAt: t },
        { id: "m2", teamAId: "A", teamBId: "C", venueId: "v1", startsAt: new Date(t.getTime() + 60 * 60000) },
      ],
      { matchDurationMinutes: 90 },
    );
    expect(conflicts.map((c) => c.kind).sort()).toEqual(["team_twice_same_day", "venue_double_booked"]);
  });

  it("no conflict when gap exceeds duration and different venues", () => {
    const t = new Date("2026-12-20T09:00:00Z");
    const conflicts = detectConflicts(
      [
        { teamAId: "A", teamBId: "B", venueId: "v1", startsAt: t },
        { teamAId: "A", teamBId: "C", venueId: "v2", startsAt: new Date(t.getTime() + 5 * 3600000) },
      ],
      { matchDurationMinutes: 90, minTeamGapMinutes: 180 },
    );
    // same team same day still warns (per spec: same team twice in one day)
    expect(conflicts.map((c) => c.kind)).toEqual(["team_twice_same_day"]);
  });
});
