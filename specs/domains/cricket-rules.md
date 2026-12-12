---
spec: SPEC-RULES
title: Cricket Rules Engine
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [RULE]
---

# Cricket Rules Engine

An independent, reusable, **pure** scoring-rules module
(`packages/scoring-engine`). It consumes a rules profile + delivery
stream and produces match state. It knows nothing about HTTP, sockets
or the database — those belong to [live-scoring](live-scoring.md).
Separation lets the engine be unit-tested exhaustively and reused
(future sports, simulations, offline clients).

## Design contract

- `profile` (rules config) + `deliveries[]` → deterministic `MatchState`.
- Same inputs → same output, always. Replayable for audit and recovery.
- All state transitions are functions of the delivery log, never ambient.

## Requirements

### RULE-001 — Configurable rules profile
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- A tournament carries an immutable-once-live rules profile. Editing
  rules after matches exist creates a new profile version applied only
  to matches not yet started (audited).

### RULE-002 — Tennis-ball default profile
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Tennis-ball cricket is the starting profile. **PO-confirmed
  (D-011):**

**Every parameter is configurable per tournament** (organizer may vary
them — D-013). Defaults:

| Parameter | Default | Status |
|---|---|---|
| Overs per innings | 10 | Confirmed (configurable) |
| Balls per over | 6 | Confirmed (configurable) |
| Players per side | 11 | Confirmed (configurable) |
| Max overs per bowler | ceil(total/5) | Confirmed (configurable) |
| Powerplay | none | Confirmed (configurable) |
| Wide | 1 run + extra ball | Confirmed (configurable) |
| No-ball | 1 run + extra ball + **free hit** | Confirmed (configurable) |
| Free hit | enabled — follows no-ball | Confirmed |
| Byes / leg-byes / penalty runs | **not automated** — no engine rule types; umpire/scorer record such runs manually (interpretation — confirm: scored as normal runs or a manual correction entry) | Confirmed pending interpretation |
| LBW | **disabled** | Confirmed (configurable) |
| Last-man batting | disabled | Confirmed (configurable) |
| Tie resolution | super over, else shared/replay | OQ-RULE-02 |

### RULE-003 — Runs and boundaries
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Configurable boundary values (4/6); option "all-run only" (no boundary
  credit) for grounds without ropes. **Open Question** OQ-RULE-03:
  does the MVP need declared runs vs boundary distinction, or is
  "4 or 6" sufficient?

### RULE-004 — Extras
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Wide, no-ball are engine-supported extras (per RULE-002 profile).
  Byes, leg-byes and penalty runs have **no engine types** — umpire/
  scorer handle them manually (per D-011; scorer records the resulting
  runs via normal delivery or documented manual-correction entry).

### RULE-005 — Wickets & dismissal types
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Configurable set; MVP supports: bowled, caught, run out, stumped,
  hit wicket, retired hurt/out. LBW and handled-ball/obstructing are
  profile-gated. Each dismissal records: type, dismissed batsman,
  fielder(s), bowler credit.

### RULE-006 — Strike rotation
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Automatic: odd runs rotate; over end rotates; configurable "cross on
  catch/wicket" toggle (local variation). New batsman always selectable.

### RULE-007 — Free hit
- **Status:** Proposed | **Priority:** P1 | **Class:** Proposed
- Follows no-ball when enabled; dismissals limited per profile (run out /
  stumped allowed, bowled/caught not).

### RULE-008 — Super over
- **Status:** Proposed | **Priority:** P1 | **Class:** Proposed
- Enabled when profile says so and match is tied; configured overs/balls,
  wickets allowed. If super over also ties → profile decides
  (boundary count / shared / replay) — **Open Question** OQ-RULE-02.

### RULE-009 — Abandoned / no-result matches
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Match can be declared abandoned (any stage) or no-result; points
  behaviour configured in tournament points config (POINTS-003). No DLS.

### RULE-010 — Last-man batting
- **Status:** Proposed | **Priority:** P2 | **Class:** Future Enhancement
- Local rule: last batsman continues alone. Profile flag; off in MVP.

### RULE-011 — Minimum overs for a result
- **Status:** Proposed | **Priority:** P1 | **Class:** Proposed
- For interrupted matches: configurable minimum overs for a result;
  below it → no result. No DLS target math in MVP — **Open Question**
  OQ-RULE-04 on simple run-rate target as a cheap alternative.

### RULE-012 — Bowling constraints
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Max overs per bowler; no consecutive overs by same bowler; engine
  rejects violations at bowler selection, not at record time.

### RULE-013 — Innings/match end conditions
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Innings ends: overs complete OR all out OR target reached (2nd innings)
  OR declaration (if enabled). Match ends: result, tie, super over, or
  abandoned. Engine emits terminal state; persistence layer marks it.

### RULE-014 — Profile versioning & audit
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Rules profiles are versioned; every match records the exact profile
  version it was scored under. Replay must reproduce history.

## Rule-interaction edge cases (must be spec'd + tested)

- No-ball + run out on free hit → legal dismissal, runs credited how?
- Wide + stumping → stumped off wide is a wicket; wide still counts.
- Over boundary: 6 needed off last ball + wide on last ball → delivery
  doesn't count; who faces?
- Retired hurt batsman returning — position in batting order.
- Run-out mid-pitch on boundary attempt — runs completed before wicket?
- Last-man + rotation — nonsensical state must be engine-rejected.

These live as test scenarios in the engine test suite; each maps to
RULE IDs in `traceability/`.

## Open questions
- OQ-RULE-01: RESOLVED by D-011 + D-013 (defaults confirmed, all
  configurable per tournament). Remaining item only: how manual extras
  (byes/leg-byes/penalty) are entered — normal runs vs correction entry.
- OQ-RULE-02: super-over-tie and abandoned-match resolution.
- OQ-RULE-03: boundary-only vs all-run scoring needed at MVP?
- OQ-RULE-04: cheap interrupted-match target rule (average run rate)
  as DLS substitute — acceptable locally?
- OQ-RULE-05: penalty runs — real usage locally or drop from MVP?
