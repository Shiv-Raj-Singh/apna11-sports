---
spec: SPEC-STAT
title: Statistics
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [STAT]
---

# Statistics

All statistics are **derived from approved match data** — never stored as
hand-entered numbers. Recomputed when a result is approved or corrected.

## Requirements

### STAT-001 — Computation trigger
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Stats and standings recompute on result approval (MATCH-007) and on
  audited corrections. Match-level stats materialize at approval;
  career stats roll up from match stats.

### STAT-002 — Batting statistics
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Per match, tournament, career: matches, innings, runs, balls,
  not-outs, high score, average (`runs/(innings − not-outs)`, if
  denominator = 0 → average = runs), strike rate (`runs/balls × 100`),
  4s, 6s, 50s/100s (low frequency in short formats — keep anyway).

### STAT-003 — Bowling statistics
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Overs (balls/6 rendered `x.y`), maidens (MVP: track, may always be 0),
  runs conceded, wickets, economy (`runs/overs`), average
  (`runs/wickets`, ∞ → displayed `–` when wickets = 0), strike rate,
  best figures.

### STAT-004 — Fielding statistics
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Catches, run-outs (assisted), stumpings per player.

### STAT-005 — Partnerships
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Per wicket: pair, runs, balls. Derived from delivery log.

### STAT-006 — Orange Cap (most runs)
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Leaderboard by runs; tie-break: fewer innings → higher strike rate →
  alphabetical. Configurable final tie-break — OQ-STAT-01.

### STAT-007 — Purple Cap (most wickets)
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Leaderboard by wickets; tie-break: better average → better economy →
  fewer overs.

### STAT-008 — Player of the Match
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- MVP: organizer selects per completed match (audited). Formula-based
  auto-suggestion is Phase 2.

### STAT-009 — Player of the Tournament / MVP
- **Status:** Proposed | **Priority:** P2 | **Class:** Future Enhancement
- Documented formulas deferred — see OQ-STAT-02.

### STAT-010 — Player rankings
- **Status:** Proposed | **Priority:** P2 | **Class:** Future Enhancement

## Rounding & display rules

- Averages, strike rate, economy: 2 decimals, standard half-up rounding.
- Division-by-zero conventions per stat defined above — never `NaN`/`∞`
  rendered raw.
- Overs arithmetic is in balls internally (2.3 overs = 15 balls), never
  decimal-fractioned overs.

## Eligibility rules (proposed)

- Leaderboards require minimum participation to avoid fluke leaders:
  batting ≥ 2 innings OR ≥ 30% of team's innings; bowling ≥ 1 over
  bowled. **Open Question** OQ-STAT-01 — confirm thresholds per
  tournament size.

## Open questions
- OQ-STAT-01: tie-break order + eligibility thresholds.
- OQ-STAT-02: MVP formula (e.g. points per run/wicket/catch) — needed
  only when Player of the Tournament ships.
