/**
 * FIXTURE-001/002/006 — pure fixture generation, scheduling and
 * conflict detection. No I/O; fully unit-testable like the scoring engine.
 */

export type SlotRef =
  | { kind: "team"; teamId: string }
  | { kind: "winner"; matchIndex: number }
  | { kind: "loser"; matchIndex: number }
  | { kind: "seed"; rank: number }; // resolved later from table position (hybrid)

export interface GeneratedFixture {
  stage: "league" | "knockout" | "final";
  round: number;
  stageLabel: string;
  a: SlotRef;
  b: SlotRef;
}

/** Circle-method round robin: n teams -> n-1 rounds (or n for odd n with byes skipped). */
export function roundRobin(teamIds: string[]): GeneratedFixture[] {
  const ids = [...teamIds];
  if (ids.length % 2 === 1) ids.push("BYE");
  const n = ids.length;
  const rounds: GeneratedFixture[] = [];
  const ring = ids.slice(1);
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = i === 0 ? ids[0]! : ring[i - 1]!;
      const b = ring[n - 2 - i]!;
      if (a !== "BYE" && b !== "BYE") {
        rounds.push({ stage: "league", round: r + 1, stageLabel: `Round ${r + 1}`, a: team(a), b: team(b) });
      }
    }
    ring.unshift(ring.pop()!);
  }
  return rounds;
}

const team = (teamId: string): SlotRef => ({ kind: "team", teamId });

/**
 * Single-elimination bracket seeded in order (seeds[0] = strongest).
 * Non-power-of-2: top `byes` seeds advance directly to round 2.
 * Returns fixtures whose a/b may reference earlier generated matches.
 */
export function knockoutBracket(seeds: string[]): GeneratedFixture[] {
  const n = seeds.length;
  if (n < 2) return [];
  const size = 2 ** Math.ceil(Math.log2(n));
  const rounds = Math.log2(size);
  const byes = size - n;
  const fixtures: GeneratedFixture[] = [];
  // Round 1: play-in matches among the lowest (n - byes) seeds
  const r1Matches = (n - byes) / 2;
  for (let i = 0; i < r1Matches; i++) {
    fixtures.push({
      stage: rounds === 1 ? "final" : "knockout",
      round: 1,
      stageLabel: r1Matches === 1 ? labelFor(rounds, 1) : `${labelFor(rounds, 1)} ${i + 1}`,
      a: team(seeds[byes + i]!),
      b: team(seeds[n - 1 - i]!),
    });
  }
  // Round 2+: bye seeds enter, winners feed forward
  let entrants: SlotRef[] = [
    ...seeds.slice(0, byes).map(team),
    ...fixtures.map((_, i) => ({ kind: "winner" as const, matchIndex: i })),
  ];
  for (let r = 2; r <= rounds; r++) {
    const count = entrants.length / 2;
    const base = fixtures.length;
    for (let i = 0; i < count; i++) {
      fixtures.push({
        stage: r === rounds ? "final" : "knockout",
        round: r,
        stageLabel: count === 1 ? labelFor(rounds, r) : `${labelFor(rounds, r)} ${i + 1}`,
        a: entrants[i]!,
        b: entrants[entrants.length - 1 - i]!,
      });
    }
    entrants = Array.from({ length: count }, (_, i) => ({ kind: "winner", matchIndex: base + i }));
  }
  return fixtures;
}

function labelFor(totalRounds: number, round: number): string {
  const remaining = totalRounds - round;
  if (remaining === 0) return "Final";
  if (remaining === 1) return "Semi Final";
  if (remaining === 2) return "Quarter Final";
  return `Round ${round}`;
}

/** FIXTURE-001 hybrid: RR league stage + knockout placeholders seeded by table rank. */
export function hybrid(teamIds: string[], playoffTeams: number): GeneratedFixture[] {
  const league = roundRobin(teamIds);
  const seeds = Array.from({ length: playoffTeams }, (_, i) => ({ kind: "seed" as const, rank: i + 1 }));
  const offset = league.length;
  const shift = (s: SlotRef): SlotRef =>
    s.kind === "winner" || s.kind === "loser" ? { ...s, matchIndex: s.matchIndex + offset } : s;
  return [...league, ...knockoutBracketSized(seeds).map((f) => ({ ...f, a: shift(f.a), b: shift(f.b) }))];
}

function knockoutBracketSized(slots: SlotRef[]): GeneratedFixture[] {
  const n = slots.length;
  if (n === 2) {
    return [{ stage: "final", round: 1, stageLabel: "Final", a: slots[0]!, b: slots[1]! }];
  }
  if (n === 4) {
    return [
      { stage: "knockout", round: 1, stageLabel: "Semi Final 1", a: slots[0]!, b: slots[3]! },
      { stage: "knockout", round: 1, stageLabel: "Semi Final 2", a: slots[1]!, b: slots[2]! },
      { stage: "final", round: 2, stageLabel: "Final", a: { kind: "winner", matchIndex: 0 }, b: { kind: "winner", matchIndex: 1 } },
    ];
  }
  // generic power-of-2 bracket over slot refs
  const fixtures: GeneratedFixture[] = [];
  let entrants = slots;
  const rounds = Math.log2(n);
  for (let r = 1; r <= rounds; r++) {
    const count = entrants.length / 2;
    const base = fixtures.length;
    for (let i = 0; i < count; i++) {
      fixtures.push({
        stage: r === rounds ? "final" : "knockout",
        round: r,
        stageLabel: count === 1 ? labelFor(rounds, r) : `${labelFor(rounds, r)} ${i + 1}`,
        a: entrants[i]!,
        b: entrants[entrants.length - 1 - i]!,
      });
    }
    entrants = Array.from({ length: count }, (_, i) => ({ kind: "winner", matchIndex: base + i }));
  }
  return fixtures;
}

export interface ScheduleInput {
  startDate: Date;
  matchesPerDay: number;
  venueIds: string[];
  firstStartHour?: number; // default 9
  matchDurationMinutes: number; // from rules profile (overs*2*~4.5min etc.) — caller supplies
  gapMinutes?: number; // between slots same venue
}

/** Assign venue + start time round-robin over days; leaves source-only (placeholder) matches unscheduled. */
export function schedule<T extends { a: SlotRef; b: SlotRef }>(
  fixtures: T[],
  input: ScheduleInput,
): (T & { venueId: string | null; startsAt: Date | null })[] {
  const concrete = fixtures.filter((f) => f.a.kind === "team" && f.b.kind === "team");
  const placeholders = fixtures.filter((f) => f.a.kind !== "team" || f.b.kind !== "team");
  const slotMin = input.matchDurationMinutes + (input.gapMinutes ?? 30);
  const out = concrete.map((f, i) => {
    const day = Math.floor(i / input.matchesPerDay);
    const slot = i % input.matchesPerDay;
    const venueId = input.venueIds.length > 0 ? input.venueIds[i % input.venueIds.length]! : null;
    const startsAt = new Date(input.startDate);
    startsAt.setUTCDate(startsAt.getUTCDate() + day);
    startsAt.setUTCHours(input.firstStartHour ?? 9, 0, 0, 0);
    startsAt.setUTCMinutes(startsAt.getUTCMinutes() + slot * slotMin);
    return { ...f, venueId, startsAt };
  });
  return [...out, ...placeholders.map((f) => ({ ...f, venueId: null, startsAt: null }))];
}

export interface ScheduledMatch {
  id?: string;
  teamAId: string | null;
  teamBId: string | null;
  venueId: string | null;
  startsAt: Date | null;
}

export interface Conflict {
  matchId?: string;
  kind: "team_twice_same_day" | "venue_double_booked";
  detail: string;
}

/** FIXTURE-006 — warnings, never silent. minTeamGapMinutes from OQ-FIXTURE-01 (default 180). */
export function detectConflicts(
  matches: ScheduledMatch[],
  opts: { minTeamGapMinutes?: number; matchDurationMinutes: number },
): Conflict[] {
  const minGap = opts.minTeamGapMinutes ?? 180;
  const conflicts: Conflict[] = [];
  const timed = matches.filter((m) => m.startsAt);
  // same team twice in one day / below min gap
  const byTeamDay = new Map<string, ScheduledMatch[]>();
  for (const m of timed) {
    const day = m.startsAt!.toISOString().slice(0, 10);
    for (const t of [m.teamAId, m.teamBId]) {
      if (!t) continue;
      const key = `${t}:${day}`;
      byTeamDay.set(key, [...(byTeamDay.get(key) ?? []), m]);
    }
  }
  for (const [key, ms] of byTeamDay) {
    if (ms.length > 1) {
      const sorted = ms.sort((x, y) => x.startsAt!.getTime() - y.startsAt!.getTime());
      for (let i = 1; i < sorted.length; i++) {
        const gapMin = (sorted[i]!.startsAt!.getTime() - sorted[i - 1]!.startsAt!.getTime()) / 60000;
        conflicts.push({
          ...(sorted[i]!.id !== undefined ? { matchId: sorted[i]!.id } : {}),
          kind: "team_twice_same_day",
          detail: `team ${key.split(":")[0]} has ${ms.length} matches on ${key.split(":")[1]}; gap ${Math.round(gapMin)}min (min ${minGap})`,
        });
      }
    }
  }
  // venue double-booking: overlapping [start, start+duration)
  const byVenue = new Map<string, ScheduledMatch[]>();
  for (const m of timed) {
    if (!m.venueId) continue;
    byVenue.set(m.venueId, [...(byVenue.get(m.venueId) ?? []), m]);
  }
  for (const [venueId, ms] of byVenue) {
    const sorted = ms.sort((x, y) => x.startsAt!.getTime() - y.startsAt!.getTime());
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]!;
      if (sorted[i]!.startsAt!.getTime() < prev.startsAt!.getTime() + opts.matchDurationMinutes * 60000) {
        conflicts.push({
          ...(sorted[i]!.id !== undefined ? { matchId: sorted[i]!.id } : {}),
          kind: "venue_double_booked",
          detail: `venue ${venueId} double-booked at ${sorted[i]!.startsAt!.toISOString()}`,
        });
      }
    }
  }
  return conflicts;
}
