---
spec: SPEC-DR
title: Disaster Recovery Strategy
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Disaster Recovery Strategy

## What matters most

`deliveries` + `match_events` (the scoring record) — irreplaceable
user-generated history. Then: users/players/teams/tournaments. Then:
derived stats (rebuildable by replay — a genuine DR asset of the
event-log design).

## Targets (proposed, proportional to MVP)

| Metric | Target | Justification |
|---|---|---|
| RPO | ≤ 24 h (daily backup); ≤ 1 h during live tournaments | match-day data loss is reputational death |
| RTO | ≤ 4 h | village tournaments tolerate a recovery window |

## Backup plan

- Automated Postgres snapshots daily; retain 14 days; weekly retained 4 weeks.
- During `Live` tournament days: increase snapshot cadence or enable WAL
  archiving/PITR if the hosting option supports it (managed Postgres
  preferred for exactly this reason — see deployment doc).
- Backup restore is **tested**, not assumed — a restore drill is a
  pre-launch checklist item (deployment checklist template).

## Failure scenarios & response

| Scenario | Response |
|---|---|
| App crash mid-match | Restart; clients resync by version; pending queue retries (L1) |
| Bad deployment | Rollback to previous image; expand-migrate-contract migrations keep old code working |
| DB corruption | Restore latest snapshot; replay audit vs client queues for gap window |
| Accidental data edit/delete | Audit log + reversal model: correct forward, never rewrite history |
| Full infra loss | IaC-lite: Docker Compose / task definitions in repo + backup restore = rebuild |

## Runbook location

`knowledge-base/process/troubleshooting.md` holds the operational
runbook; rollback procedure template lives in `templates/rollback-plan.md`.
