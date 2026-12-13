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
  /** TOURNAMENT-012: public media — tournament gallery + per-match moments. */
  media: (tournamentId: string, matchId?: string) =>
    get<MediaRow[]>(`/tournaments/${tournamentId}/media${matchId ? `?matchId=${matchId}` : ""}`, 60),
};

export interface MediaRow {
  id: string;
  kind: "image" | "video";
  src: string | null;
  caption: string | null;
  featured: boolean;
  matchId: string | null;
  createdAt: string;
}

/** Image rows come back as `/media/:id` paths on the API origin. */
export function mediaSrc(src: string | null): string {
  if (!src) return "";
  if (src.startsWith("http")) return src;
  return `${BASE}${src}`;
}

/** YouTube/Vimeo watch URLs -> embeddable iframe src; other links return null. */
export function videoEmbedSrc(url: string): string | null {
  const yt = url.match(/(?:youtube\.com\/(?:watch\?.*v=|shorts\/)|youtu\.be\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const vm = url.match(/vimeo\.com\/(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  return null;
}

/** Same origin the socket namespace lives on (`/public`). */
export function socketUrl(): string {
  const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
  return base.replace(/\/api\/v\d+$/, "");
}
