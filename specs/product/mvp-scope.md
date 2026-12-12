---
spec: SPEC-MVP
title: MVP Definition
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# MVP Definition

The MVP proves that one non-technical organizer can run one complete
cricket tournament on Apna11 Sports, and that the public can follow it
live without accounts.

## In scope

| Capability | Requirement IDs |
|---|---|
| OTP auth, sessions, RBAC, one active scorer per match | AUTH-001..017 |
| Player self-registration + organizer approval, profiles | PLAYER-001..010 |
| Team creation, squads, playing XI | TEAM-001..007 |
| Tournament setup, venues, announcements | TOURNAMENT-001..009 |
| Round-robin + knockout fixture generation, rescheduling | FIXTURE-001..007 |
| Cricket rules engine: tennis-ball profile, configurable rules | RULE-001..014 |
| Ball-by-ball scoring, persistence, undo, recovery, result approval | SCORE-001..013, MATCH-001..008 |
| Public live scores, scorecards, fixtures, tables — no login | PUBLIC-001..008 |
| Points table with NRR | POINTS-001..006 |
| Basic batting/bowling stats, orange/purple cap, POTM | STAT-001..008 |

## Out of scope (documented, not dropped)

- Full offline-first scoring sync — Phase 2 ([offline-sync](../cross-cutting/offline-sync.md))
- Auction module — designed, optional ([auction](../domains/auction.md))
- Payments, push notifications, WhatsApp, streaming, galleries
- Hindi UI (i18n-ready architecture is in scope; translation is not)
- Native apps, additional sports, DLS, multi-scorer concurrency
- Multi-ground/multi-format fixture formats beyond RR + knockout

## Deployment & auth constraints

- **₹0 recurring first deployment** on personal free tiers only —
  Vercel Hobby + Render Free + Neon Free (proposed, NFR-012, D-010).
  No payment methods attached; limits suspend, never bill.
  See [deployment-strategy](../operations/deployment-strategy.md) and
  [match-day-readiness](../operations/match-day-readiness.md).
- **OTP delivery:** phone OTP stays the login model, but no ₹0 SMS
  option exists — launch proposal is assisted OTP via the organizer
  (AUTH-001, OQ-OPS-02). Dev OTP stays fixed-code local-only.
- **Pricing layer in, collection off:** configurable fee catalog with
  ₹1/₹2/₹3 placeholders lands in the data model now (D-012, FEE-*) —
  gateway integration stays a future module; public viewing always free.

## MVP acceptance (product level)

1. A tournament runs registration → fixtures → live scoring → final
   points table entirely on the platform.
2. A public viewer follows a live match on a phone over 3G with no login.
3. A scorer's confirmed deliveries survive app crash, refresh and
   reconnection — verified by test.
4. Player career stats accumulate correctly across matches within the
   tournament.

## Exit criteria for this planning phase

PO approves the spec set; [open questions](../../decisions/open-questions.md)
resolved or consciously deferred. Implementation begins only after approval.
