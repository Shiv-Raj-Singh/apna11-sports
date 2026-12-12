---
spec: SPEC-DEMO
title: Demo Environment & Seed Data
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Demo Environment & Seed Data

The app must be demonstrable end-to-end on `localhost` before any
deployment — a visitor (or the PO) opening the site should see a
believable village cricket tournament, not empty states. Demo data is
a product feature, not a dev convenience: it is how the app explains
itself (PUBLIC-*: no login needed to view).

## Requirements

### DEMO-001 — Complete demo tournament dataset
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- A single seed command (`pnpm db:seed:demo`) creates one full demo
  tournament: ≥4 teams, **each with exactly 11 players**, venues,
  fixtures (league + knockout shape), and a rules profile.

### DEMO-002 — Realistic player profiles
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Every demo player has a profile with realistic Indian village names,
  village, role/category, batting & bowling style, and career stats
  (matches, runs, wickets, average, strike rate) consistent with the
  seeded match data — no lorem ipsum, no "Player 1".

### DEMO-003 — Live match in progress
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- The seed leaves **one match `live`** mid-innings with a real ball-by-
  ball delivery log, so the public scorecard, current batsmen, bowler,
  required rate and overs all render with believable numbers.

### DEMO-004 — Believable results spread
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- A mix of match states: completed matches with a winner + margin,
  the live match (DEMO-003), and upcoming fixtures. Scores must be
  plausible for the format (e.g., ~60–120 per innings in 10 overs) —
  never 0 or 999. Points table and player stats must be consistent
  with the seeded deliveries.

### DEMO-005 — Local runbook & pre-deployment check
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- One documented path runs the full demo locally: `pnpm db:up` (or
  Neon dev branch) → `db:migrate` → `db:seed:demo` → `pnpm dev`
  (api :4000, web :3000). Before ANY deployment, the PO verifies the
  demo experience locally: public scorecard, player profiles, points
  table all browsable without login.
- The checklist lives in
  [match-day-readiness](match-day-readiness.md) style: start both
  servers, open `/`, click through live match → player → standings.

### DEMO-006 — Demo data is marked and idempotent
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Seed is idempotent (re-run safe, upserts) and demo rows are
  identifiable (stable `demo-*` ids / marker flag) so they can be
  cleaned or excluded. Production seeding is opt-in via env flag —
  never automatic on deploy.

## Out of scope

- Multiple simultaneous demo tournaments; user-generated content.
- Demo data for auction/payments (Future Enhancement modules).

## Open questions

- None — PO dictated this feature 2026-12-12 (D-015).
