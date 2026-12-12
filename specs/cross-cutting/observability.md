---
spec: SPEC-OBSERVABILITY
title: Logging & Monitoring
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Logging & Monitoring

## Logging

- Structured JSON logs (pino or NestJS logger) with `traceId`,
  `userId`/`role`, `tournamentId`/`matchId` where applicable.
- Levels: `debug` dev-only, `info` business events (delivery recorded,
  result approved, role change), `warn` retryable anomalies,
  `error` failures with stack.
- **Never logged:** OTP codes, tokens, full phone numbers (mask),
  request bodies containing PII, secrets.
- Audit events (AUTH-015) go to the DB audit table, not just logs.

## Metrics (MVP: basics)

- Request rate, error rate, p95 latency per route.
- Scoring health: deliveries/min, pending-write lag, socket connections,
  broadcast latency.
- Business counters: active matches, registered players.

## Monitoring & alerting (post-deployment, cost-aware)

- Health endpoint `/health` (liveness) and `/ready` (DB connectivity).
- Uptime check + error-rate alert to email/Slack — free-tier tools only
  in MVP (e.g. UptimeRobot / Better Stack free tier).
- No paid APM initially; structured logs + Postgres slow-query log
  suffice at MVP scale.

## Traceability

- Every request gets `traceId`; client errors may include it for support.
- Match audit log answers "who changed the score" — observability answers
  "what did the system do."
