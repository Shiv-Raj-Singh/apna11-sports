---
spec: SPEC-OBSERVABILITY
title: Logging & Monitoring
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [LOG]
---

# Logging & Monitoring

## Requirements

### LOG-001 — Structured logging
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- All services emit structured JSON logs (pino or NestJS logger) —
  no `console.log` in committed code. Every entry carries level,
  timestamp, `traceId`, and context ids (`userId`/`role`,
  `tournamentId`/`matchId`) where applicable.

### LOG-002 — Correlation
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Every request gets a `traceId`; it propagates through service calls,
  socket events, retries and error responses (error-handling contract).
  A reported `traceId` must reconstruct the full request path.

### LOG-003 — Business event logging
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- `info` level for every meaningful business event: delivery recorded,
  undo, scorer change, result approval, role grant, registration
  decision, rules-profile change, fixture publish.

### LOG-004 — Failure & anomaly logging
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- `warn` for retryable anomalies; `error` for failures with stack +
  traceId; every automatic recovery action logs a self-healing event
  (RES-008) — silent repair is prohibited.

### LOG-005 — Never-logged data
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- OTP codes, tokens, secrets, request bodies containing PII, full phone
  numbers (masked form only) never appear in logs — enforced in review
  + secret-scanning CI.

### LOG-006 — Audit separation
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Privileged/business-changing actions write append-only `audit_events`
  (AUTH-015) — logs are operational, the audit table is the record.

## Metrics (MVP: basics)

- Request rate, error rate, p95 latency per route.
- Scoring health: deliveries/min, pending-write lag, socket connections,
  broadcast latency.
- Self-healing counters: restarts, reconciliations, retried writes,
  resync events (RES-*).
- Business counters: active matches, registered players.

## Monitoring & alerting (post-deployment, cost-aware)

- `/health` (liveness) and `/ready` (DB connectivity) — RES-005.
- Uptime check + error-rate alert — free-tier tools only in MVP.
- No paid APM initially; structured logs + Postgres slow-query log
  suffice at MVP scale.

## Traceability

- Every request gets `traceId`; client errors may include it for support.
- Match audit log answers "who changed the score" — observability answers
  "what did the system do."
