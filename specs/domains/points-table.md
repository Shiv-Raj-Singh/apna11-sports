---
spec: SPEC-POINTS
title: Points Table
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [POINTS]
---

# Points Table

Applies to league/round-robin stages. Recomputed on result approval.

## Requirements

### POINTS-001 — Table columns
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Played, Won, Lost, Tied, No Result, Points, NRR. Sorted by points,
  then NRR, then tie-breakers (POINTS-005).

### POINTS-002 — Configurable points
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Tournament config: `winPts` (default 2), `tiePts` (1), `noResultPts`
  (1), `lossPts` (0). Stored on the tournament; changing mid-tournament
  recomputes the whole table (audited).

### POINTS-003 — No-result / abandoned handling
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Abandoned (no play) and no-result (insufficient play, RULE-009) award
  `noResultPts` each. **Open Question** OQ-POINTS-01: for knockout no
  results — replay or advance-by-seeding? (Proposed: tournament config
  chooses; default seeding-advance.)

### POINTS-004 — Net Run Rate
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- `NRR = (runs scored / overs faced) − (runs conceded / overs bowled)`,
  aggregated across all league matches, overs in balls.
- **Business rules (standard cricket convention):**
  1. Team all out before quota → quota overs used, not actual overs.
  2. Target achieved early (2nd innings) → actual overs used.
  3. Abandoned/no-result matches contribute nothing to NRR.
- Displayed to 3 decimals, half-up.

### POINTS-005 — Tie-breaking order
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Default order: points → NRR → head-to-head → most wins →
  tournament-configured fallback (seed/draw of lots recorded in audit).
  **Open Question** OQ-POINTS-02: confirm order for the first tournament.

### POINTS-006 — Qualification
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Tournament config: top-N advance to knockout; qualified teams marked on
  table; seeds feed FIXTURE-007 bracket propagation.

## Worked example

4-team single RR, win=2, NR=1. Final: A(3P: 2W 1L, 4pts, NRR +0.450),
B(2W 1L, 4pts, −0.100), C(1W 1L 1NR, 3pts), D(3L, 0). Order: A, B
(NRR decides), C, D. Top 2 → A vs B final.

**All-out NRR edge:** team bowled out for 60 in 7.2 of 10 overs →
denominator is **10.0**, not 7.2. Test case required (POINTS-004 rule 1).

## Exceptional scenarios (test obligations)

- Team plays different match counts (washouts) → points first, NRR
  protects against raw-count skew.
- Three-way points tie → order resolved by NRR, then head-to-head.
- NRR exactly tied to 3 decimals → next tie-breaker applies (display
  rounding ≠ stored precision: compute at full precision).
- Knockout no-result → per OQ-POINTS-01 config: replay or seed advance.

## Open questions
- OQ-POINTS-01: knockout washout policy.
- OQ-POINTS-02: tie-break order.
- OQ-POINTS-03: forfeits — points + NRR treatment for walkovers
  (proposed: full quota overs at forfeit score, configurable).
