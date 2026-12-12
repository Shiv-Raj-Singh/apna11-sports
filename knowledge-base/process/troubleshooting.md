---
article: KB-PROC-TROUBLE
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
related-specs: [SPEC-OBSERVABILITY, SPEC-DR]
---

# Troubleshooting Runbook (seed)

Grow this with real incidents. Each entry: symptom → checks → fix →
prevention.

## Scoring issues

| Symptom | Checks | Fix |
|---|---|---|
| Scorer's deliveries not appearing | Client pending queue? Network? `SCORER_SUPERSEDED`? | Reconnect; verify active scorer; check `deliveries` by idempotency key |
| Duplicate ball visible | Was idempotency key unique? DB unique constraint hit? | Reversal event + audit; never manual delete |
| Score wrong after correction | Reversal events in `match_events`? | Replay deliveries through engine; diff vs materialized |
| Public score stale | Socket connected? Version gap? | Client resync by version; check gateway health |

## Ops issues

| Symptom | Checks | Fix |
|---|---|---|
| 5xx on scoring write | traceId in logs; DB lock contention | Retry idempotent; inspect tx |
| Migration failure in deploy | expand/contract order; DB state | Roll forward or restore per DR doc |
| Session storms | refresh reuse detection triggered | Revoke family; investigate leak |

## Post-incident

Write it up via `templates/root-cause-analysis.md`, append prevention to
this runbook and `lessons-learned.md`.

## Health & readiness (RES-005)

| Endpoint | Meaning | Use |
|---|---|---|
| `GET /api/v1/health` | process alive, uptime | load-balancer liveness |
| `GET /api/v1/ready` | 200 = DB reachable; 503 = refuse traffic | deploy gates, monitoring |

Every request carries `x-trace-id` (honoured inbound, generated
otherwise) — quote it in incident reports; logs and error bodies echo
the same id (LOG-002).

## Reconciliation sweep (RES-004/006)

`pnpm -C apps/api reconcile` — idempotent, safe to cron hourly. Repairs
and flags, never mutates scoring history:

- **Stats drift**: `match_results.stats_recomputed_at` missing or older
  than `approved_at` → `recomputeMatch` rebuilt from the delivery log;
  emits `reconcile.stats_repaired` + audit row.
- **Stuck live matches**: `status='live'` with no match_event and no
  delivery for `STUCK_MATCH_HOURS` (default 24) → logged
  `reconcile.stuck_match` + audit row `reconcile.stuck_match_flagged`
  for the organizer to resolve manually.
- Sweep failures log `reconcile.stats_failed` — re-run anytime; audits
  are append-only.

## Backup & restore drill (SPEC-DR, NFR-010)

- Backup: `pg_dump "$DATABASE_URL" -Fc -f apna11-$(date +%F).dump` —
  daily + after every match day; store off-host.
- Restore: `pg_restore -d "$DATABASE_URL" --clean --if-exists file.dump`,
  then `pnpm -C apps/api reconcile` to rebuild derived data.
- Crown jewels: `deliveries`, `match_events`, `audit_events` — verify
  row counts against the pre-incident audit log after any restore.

## Self-healing signals in logs (RES-008, LOG-004)

| Event | Meaning | Action |
|---|---|---|
| `stats.recompute_failed` | approval committed, stats recompute threw | sweep repairs automatically |
| `stats.derive_state_failed` | delivery log fails engine replay | data corruption — investigate `deliveries` for that match |
| `otp.delivery_failed` | SMS provider error | retryable; provider failover is a deploy config |

## Rate limits (SEC-003/004)

| Surface | Limit | Scope |
|---|---|---|
| `POST /auth/otp/request` | 10 per 10 min per IP + service cooldowns | brute-force OTP |
| All non-GET writes | 60 per min per IP | accidental/in abusive write bursts |

Limits are in-memory (single-instance MVP); the Redis-backed version is
the documented scale path.
