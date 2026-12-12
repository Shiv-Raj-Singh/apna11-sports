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
