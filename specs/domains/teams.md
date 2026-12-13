---
spec: SPEC-TEAM
title: Team Management
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [TEAM]
---

# Team Management

Teams exist **within a tournament** (MVP). A team = owner, captain,
squad of approved players, logo.

## Requirements

### TEAM-001 — Team creation
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Created by a user who becomes Team Owner, or by the organizer. Fields:
  name (unique per tournament), short name/code, logo, village.
- **Business rules:** name uniqueness enforced per tournament.

### TEAM-002 — Team registration & approval
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Team registers for a tournament during the window; organizer approves.
  States: `Pending → Approved | Rejected | Withdrawn`. Audited.

### TEAM-003 — Logo
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Single logo image, same constraints as player photos (PLAYER-002).

### TEAM-004 — Squad management
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Owner/Captain adds **approved** players to the squad up to the
  tournament's `squadSize` limit (default 15 — Open Question
  OQ-TEAM-01, see worked example in `workflows/examples/`).
- **Business rules:**
  1. A player can be in only one squad per tournament (OQ-PLAYER-02).
  2. Squad changes are locked per tournament config
     (`squadLockDate` or lock-on-first-match).
  3. Every squad add/remove is audited.

### TEAM-005 — Player transfers
- **Status:** Approved | **Priority:** P2 | **Class:** Confirmed
- Moving a player between squads before lock; after lock requires
  organizer override. MVP may defer to organizer-only edits —
  **Open Question** OQ-TEAM-02.

### TEAM-006 — Playing XI
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Per match, Captain/Owner picks the playing squad from the squad,
  sized `playingSquadSize` (default 11) before a deadline (default: at
  toss). Required before scoring begins (MATCH-002). The match's
  assigned scorer may submit lineups on a team's behalf before the
  first delivery (the scorer is the person at the ground); after the
  first delivery the XI is locked and changes need an
  organizer/admin override, audited (MATCH-002).
- **Acceptance criteria:**
  - Given a squad of 15 and playing XI size 11, when the captain submits,
    then exactly 11 distinct players are locked for that match.
  - A submission with duplicate players, a size other than
    `playingSquadSize`, a non-squad player, or a captain outside the XI
    is rejected.
  - The assigned match scorer can submit either team's XI before the
    first delivery; after it, submission attempts by the scorer or a
    captain are rejected and only an organizer/admin override succeeds.

### TEAM-007 — Captain designation
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- One captain per team per match (may change between matches). Captain
  must be in the playing XI.

### TEAM-008 — Squad management in browser
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Team owner/captain or tournament admin manages squad membership from
  the web UI: browse approved registrants, add with optional jersey
  number/name, remove members; API enforces TEAM-004 rules.
- **Acceptance criteria:**
  - Given an approved team and approved registrants, when the manager
    adds a player, then the member appears in the squad and public
    team page.
  - Adding an unregistered or unapproved player is rejected with a
    readable message.

## Open questions
- OQ-TEAM-01: default squad size — proposed 15 (worked example shows the
  change process to 18).
- OQ-TEAM-02: transfers scope in MVP — organizer-only vs owner-initiated.
- OQ-TEAM-03: substitute/impact-player rules for local cricket?
