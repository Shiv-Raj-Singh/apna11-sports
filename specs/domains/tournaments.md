---
spec: SPEC-TOURNAMENT
title: Tournament Management
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [TOURNAMENT]
---

# Tournament Management

Data model supports many tournaments, seasons and villages; MVP UX is
focused on a single tournament at a time (per PO decision).

## Requirements

### TOURNAMENT-001 — Tournament creation
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Fields: name, village/locality, season label, dates, rules profile
  (RULE-002), registration window, squad size, playing squad size,
  points config, format (round robin / knockout / hybrid), description.
- Created by Organizer or Tournament Admin.

### TOURNAMENT-002 — Seasons
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Tournaments recur as seasons (e.g. "Village Cup 2026", "2027"). Season =
  child of a tournament series, keeping history per season.

### TOURNAMENT-003 — Lifecycle
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- States: `Draft → Registration → Scheduled → Live → Completed → Archived`.
- Transitions are explicit organizer actions; rollback allowed only
  Draft↔Registration; audited.

### TOURNAMENT-004 — Registration windows
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Player and team windows with open/close datetimes; enforced server-side
  for PLAYER-003 and TEAM-002.

### TOURNAMENT-005 — Eligibility configuration
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Free-form eligibility text (MVP) + structured fields for future
  enforcement (PLAYER-010).

### TOURNAMENT-006 — Tournament rules
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Two layers: (a) scoring rules profile → [cricket-rules](cricket-rules.md);
  (b) human-readable tournament rules text shown publicly.

### TOURNAMENT-007 — Grounds & venues
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Venue list per tournament (name, locality, notes). MVP: single
  tournament may still use multiple grounds; fixtures assign venue.

### TOURNAMENT-008 — Announcements
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Organizer posts announcements; shown publicly on tournament page,
  newest first. Edit/delete audited.

### TOURNAMENT-009 — History & archive
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Completed tournaments remain publicly viewable forever: results, table,
  stats, player performances. "Archived" hides from active listings only.

## Open questions
- OQ-TOURNAMENT-01: entry fee tracking fields now or with payments module?
  (Proposed: simple "paid/unpaid" flag on team registration now, real
  payments later.)
