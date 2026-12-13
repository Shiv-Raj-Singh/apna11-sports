---
spec: SPEC-PLAYER
title: Player Management
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [PLAYER]
---

# Player Management

Player identity is **permanent and global**: one profile, many tournament
registrations, career stats aggregated across all of them.

## Requirements

### PLAYER-001 — Player profile
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Description:** Persistent profile: name, photo, village/locality,
  batting style (R/L), bowling style (R/L + pace/spin/none),
  player category (batsman/bowler/all-rounder/wicket-keeper),
  jersey name + number (per team), date of birth (optional, private),
  bio (optional).
- **Business rules:**
  1. Profile is created once per user account; one user = one player
     profile.
  2. Public surface shows only the public field subset (PLAYER-009).
- **Acceptance criteria:**
  - Given a logged-in user, when they save a profile, then it is
    retrievable in future sessions and tournaments.

### PLAYER-002 — Photograph
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- One profile photo; compressed/resized on upload; max 5 MB input;
  used on profile, player card, scorecards. Storage approach deferred
  to deployment phase (local disk now, object storage later).

### PLAYER-011 — Profile avatar (upload or role-based default)
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- **Description:** every account gets a profile picture — either an
  uploaded photo or an auto-assigned default keyed to cricket role.
- **Business rules:**
  1. Upload path: client compresses to a small image (~≤150 KB webp),
     API stores it in the database (bytea) — free-tier deployments have
     no durable filesystem (OQ-OPS-03). Object storage is a later swap.
  2. Default path: when no upload exists, the UI renders a bundled
     cricket illustration matching the user's category — batsman /
     bowler / all-rounder / wicket-keeper (`PlayerProfile.category`),
     falling back to a generic cricket avatar for non-players and
     uncategorized players. Defaults are **original/generic artwork —
     never real cricketers' photographs** (licensing).
  3. Category is set on the player profile (batsman | bowler |
     allrounder | keeper); non-player roles (viewer/organizer/scorer/
     admin) always get the generic avatar.
  4. Avatar shown on profile, player card, squad/XI lists, manage
     screens — everywhere a name appears with an identity affordance.
- **Acceptance criteria:**
  - Given a batsman-category player with no upload, the profile/card
    shows the batsman default illustration.
  - Given an uploaded photo, it replaces the default everywhere and
    survives API restarts (DB-stored).

### PLAYER-003 — Tournament registration request
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Player applies to an open tournament during its registration window
  (TOURNAMENT-005). States: `Pending → Approved | Rejected | Withdrawn`.
- **Acceptance criteria:**
  - Given an open window, when a player registers, then status is Pending
    and organizer sees it in the approval queue.
  - Given a closed window, when a player attempts registration, then it
    is rejected with a clear message.

### PLAYER-004 — Approval / rejection
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Organizer approves or rejects with optional reason. Audited (AUTH-015).
  Rejection reason is visible to the player.

### PLAYER-005 — Player availability
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Player can mark availability per tournament (available / unavailable /
  injured note). Defaults to available; captains see flags when picking XI.

### PLAYER-006 — Player history
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Every tournament registration, team membership, and match appearance is
  retained — the player timeline.

### PLAYER-007 — Career statistics
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Aggregated stats across all recorded matches (see [statistics](statistics.md)).
  Never manually editable — derived only.

### PLAYER-008 — Player card
- **Status:** Approved | **Priority:** P2 | **Class:** Confirmed
- Shareable public "card" view: photo, name, village, styles, key career
  numbers. Rendered for social sharing (Open Graph meta).

### PLAYER-009 — Privacy split
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Public:** name, photo, village, styles, category, jersey, stats.
  **Never public:** phone number, date of birth (year only may be
  shown — Open Question OQ-PLAYER-01), auth/session data, rejection
  reasons beyond the player themselves.
- Enforced server-side; public serializers are whitelists, not filters
  (SEC-002).

### PLAYER-010 — Eligibility per tournament
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Tournaments may define eligibility (age band, village restriction,
  category quota). MVP: organizer verifies manually at approval; rule
  fields exist on tournament for future enforcement.

## Open questions
- OQ-PLAYER-01: show birth year publicly or nothing at all?
- OQ-PLAYER-02: can a player belong to multiple teams in the same
  tournament? (Proposed: no — one team per tournament per player.)
