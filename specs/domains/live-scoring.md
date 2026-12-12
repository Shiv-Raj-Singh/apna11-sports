---
spec: SPEC-SCORING
title: Live Scoring & Match Lifecycle
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [SCORE, MATCH]
---

# Live Scoring & Match Lifecycle

The heart of the platform. **Acknowledged scoring data is critical data.**

## Core model: persistent delivery history

The single source of truth is the append-only `Delivery` log. Match
state is a materialization of that log via the rules engine
([cricket-rules](cricket-rules.md)). Scorecards, commentary and stats
are derived views — they can always be rebuilt by replaying deliveries.

```mermaid
flowchart TD
    S[Scorer UI] -->|delivery + idempotency key| API
    API --> TX{DB transaction}
    TX --> D[(Delivery log - append only)]
    TX --> V[match.version +1]
    D --> E[Rules engine derives MatchState]
    E --> RT[Socket.IO broadcast]
    E --> CARD[Scorecard / commentary views]
```

- **Write path is transactional:** delivery insert + match version bump
  commit or roll back together (SCORE-003).
- **Undo is correction-by-new-event:** the log itself is never mutated;
  a reversal event marks a prior delivery undone. Replays skip it.
  (Physical deletion reserved for admin-only audit-visible repair —
  **Open Question** OQ-SCORE-01.)

## Requirements — scoring data

### SCORE-001 — Delivery recording
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Each delivery records: innings, over, ball-in-over, batsman (striker/
  non-striker), bowler, runs off bat, extras (type+runs), wicket
  (type, dismissed player, fielders), free-hit flag, timestamp,
  idempotency key, recording scorer.

### SCORE-002 — Idempotency
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Client generates a unique key per intended delivery
  (`matchId/innings/deliverySeq/uuid`). Unique constraint on the key —
  retries return the previously recorded delivery, never a duplicate.
- **Acceptance criteria:**
  - Given a delivery POST that timed out after commit, when the client
    retries the same key, then exactly one delivery exists and the
    response is the original record.

### SCORE-003 — Transactional consistency
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Delivery insert, innings totals and match version update atomically.
  No partial writes survive a crash.

### SCORE-004 — Concurrent write protection
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- MVP: exactly one active scorer (AUTH-014). Server enforces:
  writes only from the current designated scorer; optimistic concurrency
  via `match.version` (client sends expected version, server rejects
  stale writes with `409 VERSION_CONFLICT` + latest state).

### SCORE-005 — Scorer state visibility
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- The scoring UI distinguishes **pending** (sent, unconfirmed) vs
  **confirmed** deliveries. On reconnect, pending items are retried by
  idempotency key, then the confirmed state is loaded — the scorer
  always sees ground truth, never optimistic state as final.

### SCORE-006 — Innings management
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Engine-driven: target computation, innings transition, all-out,
  overs-complete. Innings break is an explicit match event in the log.

### SCORE-007 — Batsman/bowler selection
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Fall of wicket → batsman picker (remaining XI); over end → bowler
  picker (constraints from RULE-012 enforced at selection).

### SCORE-008 — Partnerships & commentary
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Partnerships derived (pair runs + balls). Auto-generated ball-by-ball
  commentary text from delivery data; scorer may add free-text notes.

### SCORE-009 — Undo
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Undo reverses the most recent **undoable** event (delivery, innings
  break, etc.) via reversal event. Depth: configurable, default
  unlimited within innings but each undo is itself audited.
- **Acceptance criteria:**
  - Given deliveries D1..D3, when undo ×2, then state equals replay of
    D1 alone, and the audit shows two reversal events.

### SCORE-010 — Correction
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Correct a non-latest delivery = undo back to it + re-score forward.
  Admin correction path exists (AUTH-016) for locked matches.

### SCORE-011 — Scoring audit history
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Complete event log (deliveries + reversals + scorer changes + edits)
  is retained and viewable by organizer/admin; powers J6 dispute flow.

### SCORE-012 — Crash recovery & reconnection
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- On reopen/reconnect: fetch match by version → load confirmed state →
  reconcile pending queue by idempotency key → resume at the exact
  scoring step (e.g. mid-over awaiting next ball, or blocked on
  batsman/bowler selection).
- **Acceptance criteria:**
  - Given a crash after 3.2 overs, when the scorer reopens, then the UI
    shows exactly 3.2 overs confirmed and no data re-entry is needed.

### SCORE-013 — Pending queue (MVP offline tolerance)
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Unconfirmed deliveries persist in on-device storage and auto-retry.
  Full offline match support (scoring whole overs disconnected, sync
  with conflict resolution) is **Phase 2** — see
  [offline-sync](../cross-cutting/offline-sync.md).

## Requirements — match lifecycle

### MATCH-001 — Toss
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Record toss winner + decision (bat/field) before first delivery.
  Editable until first delivery, audited.

### MATCH-002 — Playing squad lock
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Both teams' playing XI locked before first delivery (TEAM-006);
  late change requires organizer override, audited.

### MATCH-003 — Match start
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- A fixture becomes a live match when scorer opens it after toss+XI.
  States: `Scheduled → Toss → Live → InningsBreak → Live → Completed |
  Abandoned | NoResult` (→ `ResultApproved`).

### MATCH-004 — Interruptions
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Scorer records interruption start/end (rain, injury, other). Play
  resumes in place; overs reduction decided by organizer + engine
  (RULE-011 minimum-overs). Interruption events in the audit log.

### MATCH-005 — Scorer reassignment
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Implements AUTH-014 at match level; handoff event in match audit.

### MATCH-006 — Result calculation
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Engine computes result (win margin, tie, no result) at terminal state.
  Provisional until approved.

### MATCH-007 — Result approval
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Organizer (or umpire △) approves the result → match locks for normal
  scoring → points table & stats commit (POINTS-002, STAT-001).
  Reopening a completed match = audited admin action.

### MATCH-008 — Shareable match link
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Stable public URL per match (`/t/{tournament}/m/{match}`) shareable
  from scoring and public views; OG metadata for social previews.

## Public broadcast contract

Every confirmed delivery/version bump emits a Socket.IO event
(`match:{id}:update`) with the derived public scorecard diff —
see [realtime](../cross-cutting/realtime.md). Public viewers never
receive scorer-internal fields.

## Open questions
- OQ-SCORE-01: is physical deletion of a delivery ever allowed, or is
  the log strictly reversal-only? (Proposed: reversal-only; admin
  "repair" tool = Phase 2.)
- OQ-SCORE-02: MVP scorer UI — full per-field entry (batsman, bowler,
  fielder each ball) vs quick-tap defaults with detail on demand?
  (Proposed: quick-tap, detail on wicket/boundary.)
