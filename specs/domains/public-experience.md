---
spec: SPEC-PUBLIC
title: Public Viewer Experience
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [PUBLIC]
---

# Public Viewer Experience

Everything on this surface requires **no authentication** and must work
on the cheapest phone over 3G. Public pages are server-rendered /
cacheable; only live score updates use sockets (with polling fallback).

## Requirements

### PUBLIC-001 — Public home
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Home shows live matches first, then upcoming, then recent results,
  announcements. No login wall anywhere on public routes.

### PUBLIC-002 — Live match view
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Real-time scorecard: score, overs, run rate, current batsmen/bowler,
  recent deliveries, full scorecard tab. Updates via Socket.IO
  (`match:{id}:update`); graceful fallback to 15 s polling
  ([realtime](../cross-cutting/realtime.md)).

### PUBLIC-003 — Ball-by-ball commentary
- **Status:** Proposed | **Priority:** P1 | **Class:** Confirmed
- Reverse-chronological auto-commentary (SCORE-008) + scorer notes.

### PUBLIC-004 — Match lists
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Live / upcoming / completed lists per tournament, filterable by team.

### PUBLIC-005 — Fixtures
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Published fixtures with date, time, venue, teams; result links for
  completed; bracket view for knockouts.

### PUBLIC-006 — Public player & team pages
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Public subset only (PLAYER-009): player card + career stats; team page
  = squad, results, player list. No contact/personal data — SEC-002.

### PUBLIC-007 — Points table & leaderboards
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Points table (POINTS-*), top scorers/wicket-takers, orange/purple cap
  standings (STAT-006/007).

### PUBLIC-008 — Shareable links
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Every public page has a stable URL; match/player/team links render OG
  previews for WhatsApp/social sharing (MATCH-008, PLAYER-008).

## Performance contract (ties to NFR-003)

- Public page first load ≤ 3 s on 3G; live scorecard payload ≤ 50 KB.
- Cache-friendly: public GETs carry ETags; completed-match pages are
  effectively immutable once result approved.
