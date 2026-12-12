---
spec: SPEC-FIXTURE
title: Fixtures & Scheduling
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [FIXTURE]
---

# Fixtures & Scheduling

## Requirements

### FIXTURE-001 — Supported formats (MVP)
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Round robin** (single: each pair once) and **single-elimination
  knockout**. Hybrid "league then knockout" composed of a RR group stage
  + a knockout bracket seeded by table position.
- Future: double RR, multiple groups, qualifiers/eliminators,
  super overs are match-level not fixture-level.

### FIXTURE-002 — Automatic fixture generation
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Business rules:**
  1. Generation input: approved teams, format, venue list, date window,
     matches-per-day limit.
  2. RR ordering uses a standard circle method; seeded knockout bracket
     places byes for non-power-of-2 team counts.
  3. Generated fixtures are `Draft` until organizer publishes.
- **Acceptance criteria:**
  - Given 6 approved teams and single RR, when fixtures generate, then
    15 matches exist, each team plays 5, no team twice on one day
    (subject to limits).

### FIXTURE-003 — Manual fixture editing
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Organizer can edit any unstarted fixture: teams (pre-start only),
  venue, start time. Audited.

### FIXTURE-004 — Match scheduling
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Each fixture has venue, date, start time; unscheduled fixtures allowed
  (TBD placeholders for knockout progression — winner/loser slots).

### FIXTURE-005 — Rescheduling
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Allowed while match not completed; change recorded with reason;
  public pages update automatically; notification = announcement
  (notifications out of MVP scope).

### FIXTURE-006 — Conflict detection
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- On generation and on manual edit, detect: same team twice in one day
  (configurable), venue double-booking at overlapping times. Conflicts
  are warnings the organizer must acknowledge or fix — never silently
  allowed.
- **Acceptance criteria:**
  - Given a team already scheduled 09:00, when a second same-day match
    is scheduled at 10:00 and the gap is below the configured minimum,
    then a conflict warning is raised.

### FIXTURE-007 — Knockout progression
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- When a match result is approved (MATCH-007), winner/loser propagate
  into dependent bracket slots automatically.

## Open questions
- OQ-FIXTURE-01: minimum gap between a team's matches — proposed 3 hours
  or next-day. Tournament-configurable.
- OQ-FIXTURE-02: group-stage formats (2 groups + semis) in MVP or Phase 2?
  Proposed: Phase 2.
