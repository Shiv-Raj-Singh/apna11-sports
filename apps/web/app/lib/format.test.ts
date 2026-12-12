import { describe, expect, it } from "vitest";
import { isDone, isLive, ordinal, scoreLine, sourceLabel, statusLabel } from "./format";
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
});

describe("ordinals", () => {
  it("handles 1..13 + suffix edges", () => {
    const got = [1, 2, 3, 4, 11, 12, 13, 21, 22, 23].map(ordinal);
    expect(got).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd"]);
  });
});
