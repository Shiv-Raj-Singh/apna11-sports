"use client";

/**
 * Authenticated API calls — httpOnly cookie session (AUTH-001).
 * `credentials: "include"` sends access_token/refresh_token; on 401 we
 * try one silent refresh then surface failure to the caller.
 */
import type { CommentaryRow, MatchCard, PublicMatch } from "./types";
import { withRetry } from "./pending-queue";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

interface Envelope<T> {
  ok: boolean;
  data: T;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res = await doFetch(path, init);
  if (res.status === 401) {
    const r = await fetch(`${BASE}/auth/refresh`, { method: "POST", credentials: "include" });
    if (!r.ok) throw new ApiError(401, "UNAUTHORIZED", "session expired");
    res = await doFetch(path, init);
  }
  const body = (await res.json().catch(() => ({}))) as Envelope<T> & {
    error?: { code?: string; message?: string; details?: string[] };
  };
  if (!res.ok || body.ok === false) {
    const e = body.error;
    throw new ApiError(
      res.status,
      e?.code ?? `HTTP_${res.status}`,
      e?.message ?? e?.details?.join("; ") ?? `request failed (${res.status})`,
    );
  }
  return body.data;
}

function doFetch(path: string, init?: RequestInit) {
  return fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
}

export interface PlayerProfile {
  id: string;
  village: string | null;
  battingStyle: string | null;
  bowlingStyle: string | null;
  category: string | null;
  bio: string | null;
  dob: string | null;
  photoUrl: string | null;
}

export interface PlayerHistory {
  registrations: {
    id: string;
    status: string;
    availability?: string | null;
    tournament: { id: string; name: string; season: string | null };
  }[];
  squads: { team: { id: string; name: string; tournamentId: string } }[];
  appearances: { matchId: string; teamId: string; role: string | null }[];
}

export interface Me {
  id: string;
  name: string;
  status: string;
  roles: { role: string; scopeType: string; scopeId: string }[];
  profile: PlayerProfile | null;
  profileComplete: boolean;
}

export const auth = {
  requestOtp: (phone: string) =>
    call<{ sent: boolean }>("/auth/otp/request", { method: "POST", body: JSON.stringify({ phone }) }),
  verifyOtp: (phone: string, code: string) =>
    call<{ userId: string; isNewUser: boolean; profileComplete: boolean }>("/auth/otp/verify", {
      method: "POST",
      body: JSON.stringify({ phone, code }),
    }),
  me: () => call<Me>("/users/me"),
  updateMe: (name: string) => call<Me>("/users/me", { method: "PATCH", body: JSON.stringify({ name }) }),
  playerHistory: () => call<PlayerHistory>("/players/me/history"),
  savePlayerProfile: (p: Record<string, string | undefined>) =>
    call<PlayerProfile>("/players/me/profile", { method: "PATCH", body: JSON.stringify(p) }),
  register: (tournamentId: string) =>
    call("/players/me/registrations", { method: "POST", body: JSON.stringify({ tournamentId }) }),
  logout: () => call("/auth/logout", { method: "POST" }),
};

/* ---- organizer console (tournament-scoped admin actions) ---- */

export interface QueueRow {
  id: string;
  playerId: string;
  status: string;
  reason?: string | null;
  availability?: string | null;
  player: { village: string | null; category: string | null; user: { name: string } };
}

export const manage = {
  registrationQueue: (tournamentId: string) =>
    call<QueueRow[]>(`/tournaments/${tournamentId}/registrations?status=pending`),
  decideRegistration: (tournamentId: string, registrationId: string, approve: boolean) =>
    call(`/tournaments/${tournamentId}/registrations/${registrationId}/${approve ? "approve" : "reject"}`, {
      method: "POST", body: JSON.stringify({}),
    }),
  allFixtures: (tournamentId: string) =>
    call<PublicMatch[]>(`/tournaments/${tournamentId}/fixtures/all`),
  generateFixtures: (tournamentId: string, format: string) =>
    call(`/tournaments/${tournamentId}/fixtures/generate`, { method: "POST", body: JSON.stringify({ format }) }),
  publishFixtures: (tournamentId: string) =>
    call(`/tournaments/${tournamentId}/fixtures/publish`, { method: "POST", body: JSON.stringify({}) }),
  assignScorer: (matchId: string, userId: string) =>
    call(`/matches/${matchId}/scorer`, { method: "PUT", body: JSON.stringify({ userId }) }),
  currentScorer: (matchId: string) =>
    call<{ scorerId: string | null; scorerName: string | null }>(`/matches/${matchId}/scorer`),
  userLookup: (tournamentId: string, q: string) =>
    call<UserLookupRow[]>(`/users/lookup?tournamentId=${encodeURIComponent(tournamentId)}&q=${encodeURIComponent(q)}`),
};

export interface UserLookupRow {
  id: string;
  name: string;
  phone: string;
}

/* ---- scorer write-path (SCORE-001..013, MATCH-001..007) ---- */

export interface Roster {
  playerId: string;
  name: string;
  role: string;
}

export interface ScorerState {
  version: number;
  status: string;
  card: MatchCard | null;
  superOverPending: boolean;
  next: { innings: number; over: number; ball: number } | null;
  dismissedIds: string[];
  retiredHurtIds: string[];
  lastBowlerId: string | null;
  playingSquadSize?: number;
  squads?: { teamA: Roster[]; teamB: Roster[] };
  xi: { teamA: Roster[]; teamB: Roster[] };
  names: Record<string, string>;
  lastDeliveries: { seq: number; innings: number; over: number; ball: number; idempotencyKey: string }[];
}

export interface DeliveryPayload {
  idempotencyKey: string;
  expectedVersion: number;
  innings: number;
  over: number;
  ball: number;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  runsOffBat: number;
  extras?: { type: "wide" | "noBall" | "correction"; runs: number };
  wicket?: { kind: string; outPlayerId: string; fielderIds?: string[] };
  freeHit?: boolean;
  crossedOnWicket?: boolean;
  note?: string;
}

const post = <T>(path: string, body?: unknown) =>
  call<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });

export const scorerApi = {
  state: (matchId: string) => call<ScorerState>(`/matches/${matchId}/state`),
  history: (matchId: string) => call(`/matches/${matchId}/history`),
  delivery: (matchId: string, d: DeliveryPayload) =>
    // RES-002: idempotency key makes bounded retry safe
    withRetry(() =>
      post<{ delivery: unknown; version: number; card: MatchCard; replayed?: boolean }>(
        `/matches/${matchId}/deliveries`,
        d,
      ),
    ),
  undo: (matchId: string, expectedVersion: number) =>
    post<{ version: number; card: MatchCard }>(`/matches/${matchId}/undo`, { expectedVersion }),
  toss: (matchId: string, winnerId: string, decision: "bat" | "field") =>
    post(`/matches/${matchId}/toss`, { winnerId, decision }),
  submitXi: (matchId: string, teamId: string, playerIds: string[], captainId: string) =>
    post(`/matches/${matchId}/xi`, { teamId, playerIds, captainId }),
  start: (matchId: string) => post(`/matches/${matchId}/start`),
  transition: (matchId: string, to: string) => post(`/matches/${matchId}/status`, { to }),
  interruption: (matchId: string, kind: "start" | "end", reason: string) =>
    post(`/matches/${matchId}/interruptions`, { kind, reason }),
  computeResult: (matchId: string) => post(`/matches/${matchId}/result`),
  approve: (matchId: string, winnerId?: string, margin?: string) =>
    post(`/matches/${matchId}/result/approve`, { winnerId, margin }),
  commentary: (matchId: string) => call<CommentaryRow[]>(`/matches/${matchId}/commentary`),
  potm: (matchId: string, playerId: string) =>
    post(`/matches/${matchId}/player-of-match`, { playerId }),
};
