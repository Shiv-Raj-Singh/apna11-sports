import type { NextFunction, Request, Response } from "express";

/**
 * SEC-004 — in-memory sliding-window rate limiter. Single-instance MVP
 * scope (NFR-005); a Redis-backed limiter is the documented scale path.
 * Fails open on nothing — limits are per key, keyed by IP by default.
 */
interface Bucket {
  hits: number[];
}

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  key?: (req: Request) => string;
}

const buckets = new Map<string, Bucket>();
let lastSweep = Date.now();

function sweep(windowMs: number) {
  const now = Date.now();
  if (now - lastSweep < windowMs) return;
  lastSweep = now;
  const cutoff = now - windowMs;
  for (const [key, b] of buckets) {
    b.hits = b.hits.filter((t) => t > cutoff);
    if (b.hits.length === 0) buckets.delete(key);
  }
}

export function rateLimit(opts: RateLimitOptions) {
  const keyFn = opts.key ?? ((req: Request) => req.ip ?? "unknown");
  return (req: Request, res: Response, next: NextFunction) => {
    // CORS preflight is not a write — throttling it would block the real
    // request even when the client is under the limit.
    if (req.method === "OPTIONS") return next();
    sweep(opts.windowMs);
    const key = keyFn(req);
    const now = Date.now();
    const cutoff = now - opts.windowMs;
    const b = buckets.get(key) ?? { hits: [] };
    b.hits = b.hits.filter((t) => t > cutoff);
    if (b.hits.length >= opts.max) {
      res
        .status(429)
        .json({ ok: false, error: { code: "RATE_LIMITED", message: "Too many requests — try again shortly" } });
      return;
    }
    b.hits.push(now);
    buckets.set(key, b);
    next();
  };
}
