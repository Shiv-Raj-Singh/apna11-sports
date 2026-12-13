import { describe, expect, it } from "vitest";
import { chaseLine, chaseRuns, isDone, isLive, ordinal, resultLabel, scoreLine, sourceLabel, statusLabel } from "./format";
import type { PublicMatch } from "./types";

const match = (over: Partial<PublicMatch>): PublicMatch => ({
  id: "m1",
  tournamentId: "t1",
  stage: "league",
  round: 1,
  stageLabel: "League",
  startsAt: null,
  status: "scheduled",
  teamA: { name: "Rampur Royals", code: "RPR" },
  teamB: { name: "Bithoor Stars", code: "BTS" },
  venue: null,
  result: null,
  ...over,
});

describe("PUBLIC-001 status buckets", () => {
  it("live: live/inningsBreak/toss", () => {
    expect(isLive(match({ status: "live" }))).toBe(true);
    expect(isLive(match({ status: "inningsBreak" }))).toBe(true);
    expect(isLive(match({ status: "scheduled" }))).toBe(false);
  });
  it("done: completed/resultApproved with result", () => {
    expect(isDone(match({ status: "completed", result: { winnerId: "x", margin: "won by 5 runs", status: "approved" } }))).toBe(true);
    expect(isDone(match({ status: "completed" }))).toBe(false);
    expect(isDone(match({ status: "abandoned" }))).toBe(false);
  });
});

describe("PUBLIC-004/005 TBD slot labels", () => {
  it("seed refs become league positions", () => {
    expect(sourceLabel("seed:1")).toBe("League 1st");
    expect(sourceLabel("seed:4")).toBe("League 4th");
  });
  it("W:/L: refs resolve via the fixture's stageLabel map", () => {
    const sources = { "m-sf1": "Semi Final 1", "m-sf2": "Semi Final 2" };
    expect(sourceLabel("W:m-sf1", sources)).toBe("Winner of Semi Final 1");
    expect(sourceLabel("L:m-sf2", sources)).toBe("Loser of Semi Final 2");
    expect(sourceLabel("W:unknown", sources)).toBe("Winner of unknown");
  });
  it("empty source is plain TBD", () => {
    expect(sourceLabel(null)).toBe("TBD");
  });
});

describe("PUBLIC-002 scoreline + status labels", () => {
  const liveMatch = match({
    status: "live",
    card: {
      phase: "second_innings",
      innings: [{
        battingTeamId: "b",
        runs: 80, wickets: 0, overs: "5.2", runRate: 15, target: 102,
        batsmen: [], bowlers: [], extras: {}, fallOfWickets: [],
      }],
    },
    teamB: { id: "b", name: "Bithoor Stars", code: "BTS" },
  });
  it("scoreLine renders team code and innings", () => {
    expect(scoreLine(liveMatch)).toBe("BTS 80/0 (5.2)");
    expect(scoreLine(match({ status: "scheduled" }))).toBeNull();
  });
  it("statusLabel covers live, scheduled, results, terminal", () => {
    expect(statusLabel(liveMatch)).toBe("LIVE");
    expect(statusLabel(match({ status: "resultApproved", result: { winnerId: "a", margin: "won by 4 wickets", status: "approved" } }))).toBe("won by 4 wickets");
    expect(statusLabel(match({ status: "abandoned" }))).toBe("Abandoned");
  });
  it("statusLabel: scheduled without start time shows Unscheduled (FIXTURE-004)", () => {
    expect(statusLabel(match({ status: "scheduled", startsAt: null }))).toBe("Unscheduled");
    expect(statusLabel(match({ status: "scheduled", startsAt: "2027-01-15T10:00:00.000Z" }))).not.toBe("Unscheduled");
  });
});

describe("result + chase labels", () => {
  it("resultLabel names the winner before the margin", () => {
    const m = match({
      status: "resultApproved",
      teamA: { id: "ta", name: "Bithoor Blasters", code: "BTB" },
      result: { winnerId: "ta", margin: "won by 25 runs", status: "approved" },
    });
    expect(resultLabel(m)).toBe("Bithoor Blasters won by 25 runs");
    expect(statusLabel(m)).toBe("Bithoor Blasters won by 25 runs");
  });
  it("resultLabel normalizes legacy singular margins and unknown winners", () => {
    expect(resultLabel(match({
      result: { winnerId: "zzz", margin: "won by 1 runs", status: "approved" },
    }))).toBe("won by 1 run");
    expect(resultLabel(match({ result: null }))).toBeNull();
  });
  it("chaseLine shows runs needed off balls remaining", () => {
    const m = match({
      status: "live",
      card: {
        phase: "second_innings",
        innings: [{ battingTeamId: "b", runs: 80, wickets: 2, overs: "9.4", runRate: 8.3, target: 120,
          batsmen: [], bowlers: [], extras: {}, fallOfWickets: [] }],
        current: { inningsIndex: 1, strikerId: "p1", nonStrikerId: "p2", target: 120, requiredRunRate: 9.2, ballsRemaining: 26 },
      },
    });
    expect(chaseLine(m)).toBe("need 40 off 26 · target 120");
    expect(chaseLine(match({ status: "live" }))).toBeNull();
  });
  it("chase requirement hidden once the match ends (UX-002)", () => {
    const inn = { battingTeamId: "b", runs: 5, wickets: 0, overs: "0.1", runRate: 30, target: 5,
      batsmen: [], bowlers: [], extras: {}, fallOfWickets: [] };
    const over = {
      phase: "second_innings" as const,
      innings: [inn],
      current: { inningsIndex: 1, strikerId: "p1", nonStrikerId: "p2", target: 5, requiredRunRate: 0, ballsRemaining: 58 },
    };
    const card = { ...over, innings: [{ ...inn, runs: 11 }] };
    expect(chaseRuns(match({ status: "completed", card }))).toBeNull();
    expect(chaseRuns(match({ status: "resultApproved", card }))).toBeNull();
    expect(chaseLine(match({ status: "completed", card }))).toBeNull();
    expect(chaseRuns(match({ status: "live", card: over }))).toEqual({ remaining: 0, target: 5 });
  });
});

describe("ordinals", () => {
  it("handles 1..13 + suffix edges", () => {
    const got = [1, 2, 3, 4, 11, 12, 13, 21, 22, 23].map(ordinal);
    expect(got).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd"]);
  });
});
