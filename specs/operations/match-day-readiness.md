---
spec: SPEC-MATCHDAY
title: Match-Day Readiness Checklist
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Match-Day Readiness Checklist

Ops checklist for running a live match on the ₹0 free-tier stack
([deployment-strategy](deployment-strategy.md)). Free tiers sleep — the
whole point of this checklist is warming and verifying **before** the
first ball.

## T−24 h

- [ ] Render instance-hours budget check: this month's usage < ~600 of
      750 hrs (dashboard → Monthly Included Usage)
- [ ] Neon storage < 80% of 1 GB; egress < 80% of 5 GB
- [ ] Latest `pg_dump` backup exists and is fresh
- [ ] Scorer's login verified; scorer assigned to the match (AUTH-014)
- [ ] Ground connectivity sanity check (venue's actual signal — decides
      whether L1 tolerance suffices or the match needs a plan B scorer)

## T−1 h — warm-up

- [ ] **Wake the API:** hit `https://<app>.onrender.com/health` — expect
      ~1 min Render spin-up page the first time; confirm 200
- [ ] **Wake the DB:** hit `/ready` — first Neon query after 5-min idle
      pays scale-to-zero latency; confirm ready=true
- [ ] **Keep-warm for match window:** start scheduled pings (GH Actions
      cron or any free cron hitting `/health` every ~10 min) **for the
      match duration only** — always-on pinging wastes the 750-hr budget
      and invites the service-initiated-traffic flag
- [ ] Smoke the path end-to-end: open public match page → confirm live
      socket or polling fallback works
- [ ] Scorer opens the match, completes toss + playing XI lock early —
      catches auth/scorer-scope issues before play

## During the match — monitor

- [ ] Scorer UI pending-badge stays at 0 (deliveries confirming)
- [ ] Public page updating on a second device
- [ ] Socket drops → client shows reconnecting → version resync works
      (SCORE-012)

## Failure playbooks (in-match)

| Symptom | Do |
|---|---|
| Render spun down mid-match (15-min idle — shouldn't happen while sockets are active; possible during long interruption) | Any request re-wakes it (~1 min); scorer reconnects, pending queue retries, confirmed state reloads — **no deliveries lost** |
| Scorer device dies | Organizer reassigns scorer (AUTH-014); new scorer loads confirmed state — J5 |
| Version conflict / stale scorer | Server rejects write, returns latest state — resync, continue |
| Neon compute hits 100 CU-hr cap | DB suspends — deliveries queue on scorer devices (RES-007); PO decides next steps; data intact |

## Post-match

- [ ] Result approved (MATCH-007) → verify table/stats updated on public pages
- [ ] Stop keep-warm pings (save instance hours)
- [ ] Fresh `pg_dump` backup after the match-day data
- [ ] Log any anomalies into `knowledge-base/process/troubleshooting.md`

## What this checklist cannot fix

- The ~1 min Render cold start for viewers who open the app cold during
  idle periods — mitigated by keep-warm during match windows only.
- Free-tier suspensions at month limits — calendar + usage watch is the
  mitigation; real fix = paid plan (PO decision).
