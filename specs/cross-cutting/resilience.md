---
spec: SPEC-RESILIENCE
title: Resilience & Self-Healing Requirements
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [RES]
---

# Resilience & Self-Healing

Every component is designed to **detect its own failure, recover
automatically where safe, degrade gracefully where not, and always
leave a logged record** (LOG-*). No silent failure modes.

## Requirements

### RES-001 — Self-recovering services
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Any crashed/restarted service resumes without manual intervention:
  process supervisor restarts it; state comes from the DB — in-memory
  state is never authoritative. Scoring resumes via SCORE-012 resync.
- **Acceptance criteria:**
  - Given the API process is killed mid-match, when it restarts, then
    scoring continues from confirmed state with zero operator action.

### RES-002 — Bounded automatic retries
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Transient failures (network, DB deadlock, 5xx upstream) retry with
  exponential backoff + jitter + attempt cap; non-transient (4xx domain)
  never retry. Every retryable write is idempotent (SCORE-002 pattern —
  idempotency is the precondition for safe retry).
- **Acceptance criteria:**
  - Given a deadlocked delivery write, when retried with the same
    idempotency key, then exactly one delivery exists.

### RES-003 — Graceful degradation
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Defined fallbacks per dependency: socket down → REST polling (realtime
  spec); OTP provider down → clear retryable error, no half-created
  accounts (AUTH-006); stats recompute fails → match still completes,
  recompute queued and retried; images fail → placeholder, page intact.

### RES-004 — Self-healing derived data
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Derived data (scorecards, points table, stats, leaderboards) can always
  be rebuilt from the delivery log — reconciliation job detects and
  repairs drift. Authoritative data never lives only in a derived table.
- **Acceptance criteria:**
  - Given a corrupted points-table row, when reconciliation runs, then
    the row is regenerated from approved match data.

### RES-005 — Health surfaces
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- `/health` (process alive) and `/ready` (DB reachable, version check)
  endpoints; deployment and monitoring depend on them
  ([observability](observability.md)).

### RES-006 — Stuck-state detection & repair
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Scheduled sweeps find orphaned states: matches `Live` with no event
  > N hours, pending registrations past window, failed recomputes —
  auto-repair where safe, else flag to organizer/admin with a logged
  exception. Sweeps are idempotent and audited.

### RES-007 — Client-side self-healing
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Scorer/viewer clients self-recover: version-gap detection → resync
  snapshot (never patch-chase), pending queue auto-drain, stale-session
  re-auth flow, corrupted local state → clean reload of server truth.

### RES-008 — Self-healing events are observable
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Every automatic recovery action emits a structured log/audit event —
  silent self-repair is prohibited. Healing without visibility is
  indistinguishable from corruption.

## Failure-mode matrix

| Failure | Detection | Recovery | Logged |
|---|---|---|---|
| API crash | process supervisor / health | auto-restart + resync | RES-008 event |
| Scorer disconnect | missing ack / socket drop | pending queue + resync | client + server |
| Broadcast missed | version gap | snapshot resync | client log |
| Stats drift | reconciliation sweep | recompute from log | audit event |
| OTP provider down | provider error | graceful error + retry | warn event |
| DB connection loss | /ready fails | reconnect pool; refuse traffic | error event |

## Open questions
- OQ-RES-01: reconciliation sweep cadence (proposed: hourly + on-demand).
- OQ-RES-02: max auto-restart policy / backoff ceiling in deployment.
