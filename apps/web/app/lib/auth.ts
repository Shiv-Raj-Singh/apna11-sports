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
  email?: string | null;
  status: string;
  mustChangePassword?: boolean;
  canCreateTournament?: boolean;
  hasAvatar?: boolean;
  roles: { role: string; scopeType: string; scopeId: string }[];
  profile: PlayerProfile | null;
  profileComplete: boolean;
}

export interface OtpRequestResult {
  exists?: boolean;
  next?: string;
  challengeId?: string;
  expiresInSec?: number;
  delivery?: "sms" | "assisted" | "console" | "email";
  devCode?: string;
}

export interface RegisterResult {
  challengeId?: string;
  delivery?: string;
  next: string;
  userId?: string;
  status?: string;
  paymentRequestId?: string;
  amountPaise?: number;
  methods?: string[];
}

export const auth = {
  requestOtp: (phone: string) =>
    call<OtpRequestResult>("/auth/otp/request", { method: "POST", body: JSON.stringify({ phone }) }),
  verifyOtp: (phone: string, code: string) =>
    call<{ userId: string; status: string; mustChangePassword: boolean; profileComplete: boolean }>(
      "/auth/otp/verify",
      { method: "POST", body: JSON.stringify({ phone, code }) },
    ),
  register: (d: { name: string; phone: string; email: string; role: string; password: string }) =>
    call<RegisterResult>("/auth/register", { method: "POST", body: JSON.stringify(d) }),
  registerVerify: (phone: string, code: string) =>
    call<RegisterResult>("/auth/register/verify", { method: "POST", body: JSON.stringify({ phone, code }) }),
  registerPayment: (d: { paymentRequestId: string; method: "cash" | "upi_qr"; refNote?: string }) =>
    call<{ status: string; message: string }>("/auth/register/payment", {
      method: "POST",
      body: JSON.stringify(d),
    }),
  registerStatus: (phone: string) =>
    call<{ status: string; payment: { status: string; method: string; amountPaise: number; reason: string | null } | null }>(
      "/auth/register/status",
      { method: "POST", body: JSON.stringify({ phone }) },
    ),
  resubmitPayment: (d: { phone: string; method?: "cash" | "upi_qr"; refNote?: string }) =>
    call<{ status: string }>("/auth/register/resubmit-payment", {
      method: "POST",
      body: JSON.stringify(d),
    }),
  loginPassword: (identifier: string, password: string) =>
    call<{ userId: string; status: string; mustChangePassword: boolean; profileComplete: boolean }>(
      "/auth/login",
      { method: "POST", body: JSON.stringify({ identifier, password }) },
    ),
  forgotPassword: (identifier: string, channel: "mobile" | "email") =>
    call<OtpRequestResult & { sent: boolean }>("/auth/password/forgot", {
      method: "POST",
      body: JSON.stringify({ identifier, channel }),
    }),
  resetPassword: (identifier: string, code: string, password: string) =>
    call<{ reset: boolean }>("/auth/password/reset", {
      method: "POST",
      body: JSON.stringify({ identifier, code, password }),
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    call<{ changed: boolean }>("/auth/password/change", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  uploadAvatar: (dataBase64: string, mime: string) =>
    call("/users/me/avatar", { method: "POST", body: JSON.stringify({ dataBase64, mime }) }),
  deleteAvatar: () => call("/users/me/avatar", { method: "DELETE" }),
  me: () => call<Me>("/users/me"),
  updateMe: (name: string) => call<Me>("/users/me", { method: "PATCH", body: JSON.stringify({ name }) }),
  playerHistory: () => call<PlayerHistory>("/players/me/history"),
  savePlayerProfile: (p: Record<string, string | undefined>) =>
    call<PlayerProfile>("/players/me/profile", { method: "PATCH", body: JSON.stringify(p) }),
  registerForTournament: (tournamentId: string) =>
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
  /** AUTH-023: pending OTP codes for organizer relay. */
  pendingOtp: (tournamentId: string) =>
    call<PendingOtpRow[]>(`/auth/otp/pending?tournamentId=${encodeURIComponent(tournamentId)}`),
  /** TOURNAMENT-010: setup wizard. */
  createTournament: (d: {
    name: string;
    village?: string;
    season?: string;
    description?: string;
    startDate?: string;
    endDate?: string;
    playerRegOpenAt?: string;
    playerRegCloseAt?: string;
    teamRegOpenAt?: string;
    teamRegCloseAt?: string;
  }) => call<{ id: string }>("/tournaments", { method: "POST", body: JSON.stringify(d) }),
  transitionTournament: (tournamentId: string, to: string) =>
    call(`/tournaments/${tournamentId}/status`, { method: "POST", body: JSON.stringify({ to }) }),
  /** TOURNAMENT-011 + TEAM-008: teams + squads + announcements. */
  teams: (tournamentId: string) => call<TeamRow[]>(`/tournaments/${tournamentId}/teams`),
  createTeam: (tournamentId: string, d: { name: string; code: string; village?: string }) =>
    call<TeamRow>(`/tournaments/${tournamentId}/teams`, { method: "POST", body: JSON.stringify(d) }),
  decideTeam: (teamId: string, approve: boolean) =>
    call(`/teams/${teamId}/${approve ? "approve" : "reject"}`, { method: "POST", body: JSON.stringify({}) }),
  teamDetail: (teamId: string) => call<TeamDetail>(`/teams/${teamId}`),
  addSquad: (teamId: string, d: { playerId: string; jerseyNo?: number; jerseyName?: string }) =>
    call(`/teams/${teamId}/squad`, { method: "POST", body: JSON.stringify(d) }),
  removeSquad: (teamId: string, playerId: string) =>
    call(`/teams/${teamId}/squad/${playerId}`, { method: "DELETE" }),
  registrations: (tournamentId: string, status: string) =>
    call<QueueRow[]>(`/tournaments/${tournamentId}/registrations?status=${status}`),
  announce: (tournamentId: string, title: string, body: string) =>
    call(`/tournaments/${tournamentId}/announcements`, { method: "POST", body: JSON.stringify({ title, body }) }),
  deleteAnnouncement: (tournamentId: string, announcementId: string) =>
    call(`/tournaments/${tournamentId}/announcements/${announcementId}`, { method: "DELETE" }),
  tournament: (tournamentId: string) =>
    call<{ id: string; name: string; status: string; announcements: AnnouncementRow[] }>(`/tournaments/${tournamentId}`),
  /** TOURNAMENT-012: media — images, video links, moments. */
  media: (tournamentId: string, matchId?: string) =>
    call<MediaRow[]>(`/tournaments/${tournamentId}/media${matchId ? `?matchId=${matchId}` : ""}`),
  addMediaImage: (tournamentId: string, d: { dataBase64: string; mime: string; caption?: string; matchId?: string }) =>
    call<{ id: string; src: string }>(`/tournaments/${tournamentId}/media`, { method: "POST", body: JSON.stringify({ kind: "image", ...d }) }),
  addMediaVideo: (tournamentId: string, d: { url: string; caption?: string; matchId?: string }) =>
    call<{ id: string; src: string }>(`/tournaments/${tournamentId}/media`, { method: "POST", body: JSON.stringify({ kind: "video", ...d }) }),
  updateMedia: (tournamentId: string, mediaId: string, d: { caption?: string; featured?: boolean }) =>
    call(`/tournaments/${tournamentId}/media/${mediaId}`, { method: "PATCH", body: JSON.stringify(d) }),
  deleteMedia: (tournamentId: string, mediaId: string) =>
    call(`/tournaments/${tournamentId}/media/${mediaId}`, { method: "DELETE" }),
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

export function mediaUrl(src: string | null): string {
  if (!src) return "";
  return src.startsWith("http") ? src : `${BASE}${src}`;
}

export interface TeamRow {
  id: string;
  name: string;
  code: string;
  status: string;
  village: string | null;
}

export interface SquadMemberRow {
  id: string;
  playerId: string;
  jerseyNo: number | null;
  jerseyName: string | null;
  player: { user: { name: string } };
}

export interface TeamDetail extends TeamRow {
  squadMembers: SquadMemberRow[];
}

export interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  publishedAt: string;
}

export interface PendingOtpRow {
  id: string;
  assistPhone: string | null;
  assistEmail: string | null;
  assistCode: string | null;
  purpose: string;
  expiresAt: string;
  createdAt: string;
}

/* ---- superAdmin console (ADMIN-001..007, FEE-008, ANLY-002) ---- */

export interface AdminUserRow {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  status: string;
  canCreateTournament: boolean;
  createdAt: string;
  roleGrants: { role: string; scopeType: string }[];
}

export interface PaymentRow {
  id: string;
  userId: string;
  action: string;
  amountPaise: number;
  method: string;
  status: string;
  refNote: string | null;
  reason: string | null;
  createdAt: string;
  user: { id: string; name: string; phone: string; email: string | null };
}

export interface VisitorStats {
  windowDays: number;
  totalVisits: number;
  uniqueIps: number;
  registeredVisits: number;
  anonymousVisits: number;
  recent: {
    id: string; ts: string; path: string; ip: string | null; ua: string | null;
    referrer: string | null; geo: string | null; userId: string | null;
  }[];
}

export const admin = {
  users: (q: { search?: string; status?: string; role?: string; page?: number }) =>
    call<{ rows: AdminUserRow[]; total: number; page: number; pageSize: number }>(
      `/admin/users?${new URLSearchParams(
        Object.fromEntries(Object.entries(q).filter(([, v]) => v).map(([k, v]) => [k, String(v)])),
      )}`,
    ),
  user: (id: string) => call<Record<string, unknown>>(`/admin/users/${id}`),
  createUser: (d: { name: string; phone: string; email?: string; role: string; tempPassword?: string }) =>
    call<{ id: string }>("/admin/users", { method: "POST", body: JSON.stringify(d) }),
  updateUser: (id: string, d: { name?: string; email?: string; phone?: string; canCreateTournament?: boolean }) =>
    call(`/admin/users/${id}`, { method: "PATCH", body: JSON.stringify(d) }),
  setStatus: (id: string, status: "active" | "suspended" | "removed") =>
    call(`/admin/users/${id}/status`, { method: "POST", body: JSON.stringify({ status }) }),
  resetPassword: (id: string, password: string) =>
    call(`/admin/users/${id}/password`, { method: "POST", body: JSON.stringify({ password }) }),
  setRole: (id: string, op: "add" | "remove", role: string, scopeType: string, scopeId: string) =>
    call(`/admin/users/${id}/roles`, {
      method: "POST", body: JSON.stringify({ op, role, scopeType, scopeId }),
    }),
  payments: (status?: string) =>
    call<PaymentRow[]>(`/admin/payments${status ? `?status=${status}` : ""}`),
  approvePayment: (id: string) => call(`/admin/payments/${id}/approve`, { method: "POST", body: "{}" }),
  rejectPayment: (id: string, reason: string) =>
    call(`/admin/payments/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) }),
  visitors: (days = 30) => call<VisitorStats>(`/admin/visitors?days=${days}`),
};

const BASE_URL = BASE;

/** ANLY-001: fire-and-forget visitor ping — once per path per session. */
export function pingVisit(path: string) {
  if (typeof window === "undefined") return;
  const key = `v:${path}`;
  if (sessionStorage.getItem(key)) return;
  sessionStorage.setItem(key, "1");
  void fetch(`${BASE_URL}/analytics/visit`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ path, referrer: document.referrer || undefined }),
  }).catch(() => {});
}

export const apiBase = BASE_URL;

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
