/** Display helpers for the public surface (UX-002 score-first). */
import type { PublicMatch, TeamRef } from "./types";

const LIVE_STATUSES = new Set(["live", "inningsBreak", "toss"]);
const DONE_STATUSES = new Set(["completed", "resultApproved"]);

export function isLive(m: PublicMatch): boolean {
  return LIVE_STATUSES.has(m.status);
}
export function isDone(m: PublicMatch): boolean {
  return DONE_STATUSES.has(m.status) && !!m.result;
}

/** teamA/teamB -> "Rampur Royals" or the TBD slot label. */
export function teamName(t: TeamRef, sources?: Record<string, string>): string {
  if (t.name) return t.name;
  return sourceLabel(t.source, sources);
}

/** seed:N / W:<matchId> / L:<matchId> -> "League 1st" / "Winner of SF1". */
export function sourceLabel(source: string | null | undefined, labels: Record<string, string> = {}): string {
  if (!source) return "TBD";
  const seed = /^seed:(\d+)$/.exec(source);
  if (seed) return `League ${ordinal(Number(seed[1]))}`;
  const ref = /^([WL]):(.+)$/.exec(source);
  if (ref) {
    const [, winLose, matchId = ""] = ref;
    const matchName = labels[matchId] ?? matchId;
    return `${winLose === "W" ? "Winner" : "Loser"} of ${matchName}`;
  }
  return source;
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0] ?? "th");
}

export function when(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
}

export function matchTitle(m: PublicMatch, sources?: Record<string, string>): string {
  return `${teamName(m.teamA, sources)} vs ${teamName(m.teamB, sources)}`;
}

/** Live scoreline for list rows, e.g. "RPR 80/0 (5.2)". */
export function scoreLine(m: PublicMatch): string | null {
  const inn = m.card?.innings.at(-1);
  if (!inn) return null;
  const code =
    inn.battingTeamId === (m.teamA.id ?? null)
      ? (m.teamA.code ?? m.teamA.name ?? "")
      : inn.battingTeamId === (m.teamB.id ?? null)
        ? (m.teamB.code ?? m.teamB.name ?? "")
        : "";
  return `${code} ${inn.runs}/${inn.wickets} (${inn.overs})`;
}

/** Chase context for a live card, e.g. "need 34 off 26 · target 120". */
export function chaseLine(m: PublicMatch): string | null {
  const inn = m.card?.innings.at(-1);
  const ballsLeft = m.card?.current?.ballsRemaining;
  if (!isLive(m) || !inn || inn.target == null || ballsLeft == null) return null;
  return `need ${Math.max(0, inn.target - inn.runs)} off ${ballsLeft} · target ${inn.target}`;
}

/** Runs still needed + target while a chase is live; null once the match ends or no chase is on. */
export function chaseRuns(m: PublicMatch): { remaining: number; target: number } | null {
  const inn = m.card?.innings.at(-1);
  if (!isLive(m) || !inn || inn.target == null) return null;
  return { remaining: Math.max(0, inn.target - inn.runs), target: inn.target };
}

/** Stored margins predate plural-safe text — normalize "1 runs" etc. at render. */
function normalizeMargin(margin: string): string {
  return margin.replace(/\b1 runs\b/, "1 run").replace(/\b1 wickets\b/, "1 wicket");
}

/** "Bithoor Blasters won by 25 runs" — winner name + margin, falling back gracefully. */
export function resultLabel(m: PublicMatch): string | null {
  const r = m.result;
  if (!r?.margin) return null;
  const margin = normalizeMargin(r.margin);
  const winner = r.winnerId
    ? [m.teamA, m.teamB].find((t) => t.id === r.winnerId)?.name
    : undefined;
  return winner ? `${winner} ${margin}` : margin;
}

export function statusLabel(m: PublicMatch): string {
  switch (m.status) {
    case "live": return "LIVE";
    case "inningsBreak": return "INNINGS BREAK";
    case "toss": return "TOSS";
    case "scheduled": return m.startsAt ? when(m.startsAt) : "Unscheduled";
    case "resultApproved":
    case "completed": return resultLabel(m) ?? "Completed";
    case "abandoned": return "Abandoned";
    case "noResult": return "No result";
    default: return m.status;
  }
}
