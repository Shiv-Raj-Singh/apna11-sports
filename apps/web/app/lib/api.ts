/**
 * Read-only client for the public API (SPEC-PUBLIC — no auth).
 * Server components fetch with ISR caching; the live fallback poller
 * calls the same helpers from the client bundle.
 */
import type {
  CommentaryRow,
  Leaderboard,
  PartnershipInnings,
  PlayerCareer,
  PlayerPublic,
  PublicMatch,
  StandingRow,
  TeamPublic,
  Tournament,
} from "./types";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

interface Envelope<T> {
  ok: boolean;
  data: T;
}

async function get<T>(path: string, revalidate: number | "no-store"): Promise<T> {
  const res = await fetch(
    `${BASE}${path}`,
    revalidate === "no-store" ? { cache: "no-store" } : { next: { revalidate } },
  );
  if (res.status === 404) throw new ApiNotFound(path);
  if (!res.ok) throw new Error(`api ${path} -> ${res.status}`);
  const body = (await res.json()) as Envelope<T>;
  return body.data;
}

export class ApiNotFound extends Error {}

export const api = {
  tournaments: () => get<Tournament[]>("/tournaments", 60),
  tournament: (id: string) => get<Tournament>(`/tournaments/${id}`, 60),
  fixtures: (tournamentId: string) => get<PublicMatch[]>(`/tournaments/${tournamentId}/fixtures`, "no-store"),
  tournamentTeams: (tournamentId: string) => get<TeamPublic[]>(`/tournaments/${tournamentId}/teams`, 300),
  match: (id: string) => get<PublicMatch>(`/matches/${id}`, 5),
  commentary: (id: string) => get<CommentaryRow[]>(`/matches/${id}/commentary`, 15),
  partnerships: (id: string) => get<PartnershipInnings[]>(`/matches/${id}/partnerships`, 15),
  player: (id: string) => get<PlayerPublic>(`/players/${id}`, 300),
  team: (id: string) => get<TeamPublic>(`/teams/${id}`, 60),
  standings: (tournamentId: string) => get<StandingRow[]>(`/tournaments/${tournamentId}/standings`, "no-store"),
  leaderboard: (tournamentId: string) => get<Leaderboard>(`/tournaments/${tournamentId}/leaderboard`, "no-store"),
  playerStats: (id: string) => get<PlayerCareer>(`/players/${id}/stats`, 60),
};

/** Same origin the socket namespace lives on (`/public`). */
export function socketUrl(): string {
  const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
  return base.replace(/\/api\/v\d+$/, "");
}
