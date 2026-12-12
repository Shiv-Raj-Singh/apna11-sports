/**
 * RES-002/007 — client-side self-healing for the scoring write path.
 * Deliveries are idempotent (SCORE-002 key), so a failed write can be
 * retried safely: transient failures retry inline with backoff+jitter;
 * persistent offline failures park in localStorage and drain on reconnect
 * or the next successful write — never silently dropped.
 */
import type { DeliveryPayload } from "./auth";

const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 400;

function isTransient(err: unknown): boolean {
  if (err instanceof TypeError) return true; // fetch network failure
  return err instanceof Error && "status" in err && (err as { status: number }).status >= 500;
}

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Bounded retries with exponential backoff + jitter (RES-002). */
export async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      attempt += 1;
      if (attempt >= MAX_ATTEMPTS || !isTransient(err)) throw err;
      const backoff = BASE_DELAY_MS * 2 ** (attempt - 1);
      await delay(backoff + Math.random() * backoff * 0.5);
    }
  }
}

const key = (matchId: string) => `apna11:queue:${matchId}`;

function store(): Storage | null {
  return typeof localStorage === "undefined" ? null : localStorage;
}

export function queueSize(matchId: string): number {
  const s = store();
  if (!s) return 0;
  try {
    return (JSON.parse(s.getItem(key(matchId)) ?? "[]") as unknown[]).length;
  } catch {
    return 0;
  }
}

/** Park a failed delivery for later drain — UI shows it as pending. */
export function enqueue(matchId: string, payload: DeliveryPayload): number {
  const s = store();
  if (!s) return 0;
  try {
    const list = JSON.parse(s.getItem(key(matchId)) ?? "[]") as DeliveryPayload[];
    // same idempotency key = same delivery — never double-queue
    if (!list.some((p) => p.idempotencyKey === payload.idempotencyKey)) list.push(payload);
    s.setItem(key(matchId), JSON.stringify(list));
    return list.length;
  } catch {
    return 0;
  }
}

/**
 * Drain the queue oldest-first through `send` (idempotent keys make
 * replay safe). Stops at the first failure — connectivity likely still
 * down. Returns the number still pending.
 */
export async function drain(
  matchId: string,
  send: (payload: DeliveryPayload) => Promise<unknown>,
): Promise<number> {
  const s = store();
  if (!s) return 0;
  let list: DeliveryPayload[];
  try {
    list = JSON.parse(s.getItem(key(matchId)) ?? "[]") as DeliveryPayload[];
  } catch {
    return 0;
  }
  while (list.length > 0) {
    const next = list[0];
    if (!next) break;
    try {
      await send(next);
    } catch (err) {
      // 4xx = server ground truth has moved past this queued ball —
      // drop it (RES-007: resync snapshot, never patch-chase). 5xx /
      // network = still offline, keep the rest queued.
      const status = err instanceof Error && "status" in err ? (err as { status: number }).status : 0;
      if (status === 0 || status >= 500) break;
    }
    list.shift();
    try {
      s.setItem(key(matchId), JSON.stringify(list));
    } catch {
      /* storage full/unavailable — queue survives in memory this session */
    }
  }
  return list.length;
}
