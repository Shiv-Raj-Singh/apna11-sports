---
spec: SPEC-UX
title: UI/UX Specifications
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [UX]
---

# UI/UX Specifications

Design rules for the surfaces users actually touch. Audience: low-end
Android, unstable networks, low software literacy (see
[personas](../product/personas.md)).

## Principles

- **Mobile-first, 360px baseline.** Every screen designed small first;
  desktop is the adaptation, not the default.
- **Tap-first:** min 44px targets, thumb-zone placement for primary
  actions, no hover-dependent interactions.
- **Low-text:** icons + short labels; every label is an i18n message key
  (NFR-008), never a hardcoded string.
- **Forgiving:** confirmations before destructive actions, undo where
  the domain allows it, clear recovery from every error.

## Requirements

### UX-001 — Scoring screen (highest-stakes UI)
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Business rules:**
  1. One-handed operation: primary action (record ball) reachable
     bottom-third of screen.
  2. Pending vs confirmed state always visible (SCORE-005) — pending
     count badge, never silent.
  3. Quick-tap defaults (OQ-SCORE-02): common delivery = ≤2 taps;
     wicket/boundary opens detail panel.
  4. Undo is one tap away but guarded by confirm.
  5. Screen survives rotation, backgrounding, crash — resync on return.
- **Acceptance criteria:**
  - Given a scorer mid-over on 3G, when they record a delivery, then
    within 3 s they see confirmed OR a visible pending indicator.

### UX-002 — Public match view
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Score-first layout (score > overs > batsmen/bowler > recent balls);
  auto-updating without pull-to-refresh; "reconnecting" state shown,
  never stale-silent (realtime spec).

### UX-003 — Public pages, low bandwidth
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Server-rendered, ETag-cacheable, ≤50 KB scorecard payload (NFR-003);
  no autoplay media; images lazy-loaded and compressed.

### UX-004 — Navigation
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- ≤3 taps from home to: live match, points table, a team's fixtures.
  Bottom-nav on mobile; back button never traps.

### UX-005 — Forms (registration, team/tournament setup)
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- One question per screen-section; inline validation on blur;
  errors cite the field in plain language; progress preserved on
  navigation loss (draft state).

### UX-006 — Accessibility
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- WCAG AA targets on public pages: contrast, focus order, labels,
  keyboard navigation; axe-checked in E2E (test-strategy).

### UX-007 — Loading & empty states
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Every async surface shows loading skeleton or explicit empty state —
  never a blank screen; error states offer retry.

### UX-008 — Language & readability
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Plain short English (Hindi-ready strings); cricket terms used
  consistently per glossary; numbers formatted per locale.

## Wireframes

Deferred to implementation phase — this spec defines constraints and
acceptance criteria; visual design is a build-time artifact reviewed
against these requirements.
