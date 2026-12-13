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

### TOURNAMENT-010 — Organizer setup wizard (browser)
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- An approved organizer (`canCreateTournament`) completes tournament
  setup entirely in the browser — no admin/API assistance:
  create tournament -> add teams -> build squads from approved
  registrants -> generate fixtures -> publish.
- **Acceptance criteria:**
  - Given an organizer with `canCreateTournament`, when they complete
    the wizard, then a draft tournament exists with approved teams and
    published fixtures visible publicly.
  - A user without `canCreateTournament` cannot open the wizard
    (guard redirects to sign-in / denied state).
  - The wizard hands off to the existing manage console for ongoing
    operations (scorer assignment, pending codes, results).

### TOURNAMENT-011 — Manage-console authoring surfaces
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- The manage console exposes, in browser: team creation + approval,
  squad add/remove against approved registrants (TEAM-004), and an
  announcements composer (TOURNAMENT-008).
- **Acceptance criteria:**
  - Squad add rejects players without an approved registration for the
    tournament, and enforces one-squad-per-tournament and `squadSize`.
  - Announcements post/edit/delete reflect on the public tournament
    page without a deploy.

## Open questions
- OQ-TOURNAMENT-01: entry fee tracking fields now or with payments module?
  (Proposed: simple "paid/unpaid" flag on team registration now, real
  payments later.)

### TOURNAMENT-012 — Tournament media (images + video links)
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Village audiences respond to visuals, not text. Organizers (or
  superAdmin) attach unlimited media to a tournament — and to
  individual matches as "moments" galleries — from the manage
  console / match view:
  - **Images** (posters, demo photos, sponsor/announcement ads):
    client-compressed to webp <= 480KB, stored in the DB (Render disk
    is ephemeral — OQ-OPS-03), served publicly with cache headers.
    One image can be flagged `featured` and renders as the public
    page hero/banner. Match-level images render in a "Moments"
    gallery on the public match page.
  - **Video links** (YouTube/Vimeo URLs): stored as URLs only — no
    video bytes in the DB — and embedded on the public page.
- **Acceptance criteria:**
  - Given an organizer with `tournament:manage`, when they upload an
    image or add a video link, then it appears on the public
    tournament page without a deploy.
  - Upload rejects files over the byte cap or non-image MIME types;
    video rows accept only http(s) URLs.
  - The `featured` image is shown as the public hero; clearing or
    deleting it falls back to no hero.
  - Media attached to a match lists on both the match page and the
    tournament gallery; deleting the tournament cascades its media.
  - Public media list and image bytes require no auth.
  - Only the tournament manager (or superAdmin) can add, caption,
    feature, or delete media — audited.
