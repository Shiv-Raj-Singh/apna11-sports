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
| Registration-first auth: name+mobile+email+role, password & OTP sign-in, forgot-password, OTP channels (assisted launch + flagged SMS) | AUTH-001..023 |
| Sessions, RBAC, one active scorer per match | AUTH-002..017 |
| Player profiles, tournament registration + approval, avatars | PLAYER-001..011 |
| Team creation, squads, playing XI | TEAM-001..007 |
| Tournament setup, venues, announcements | TOURNAMENT-001..009 |
| Round-robin + knockout fixture generation, rescheduling | FIXTURE-001..007 |
| Cricket rules engine: tennis-ball profile, configurable rules | RULE-001..014 |
| Ball-by-ball scoring, persistence, undo, recovery, result approval | SCORE-001..013, MATCH-001..008 |
| Public live scores, scorecards, fixtures, tables — no login | PUBLIC-001..008 |
| Points table with NRR | POINTS-001..006 |
| Basic batting/bowling stats, orange/purple cap, POTM | STAT-001..008 |
| Account payments: cash + UPI-QR (manual verify), PhonePe eval flagged off, approval queue | FEE-007..009 |
| Platform admin console: user management, approvals, visitor analytics | ADMIN-001..007, ANLY-001..002 |

## Out of scope (documented, not dropped)

- Full offline-first scoring sync — Phase 2 ([offline-sync](../cross-cutting/offline-sync.md))
- Auction module — designed, optional ([auction](../domains/auction.md))
- Push notifications, WhatsApp automation, streaming, galleries
- Live payment-gateway checkout (PhonePe built behind flag, enabled only after D-018 conditions met)
- Hindi UI (i18n-ready architecture is in scope; translation is not)
- Native apps, additional sports, DLS, multi-scorer concurrency
- Multi-ground/multi-format fixture formats beyond RR + knockout

## Deployment & auth constraints

- **₹0 recurring first deployment** on personal free tiers only —
  Vercel Hobby + Render Free + Neon Free (proposed, NFR-012, D-010).
  No payment methods attached; limits suspend, never bill.
  See [deployment-strategy](../operations/deployment-strategy.md) and
  [match-day-readiness](../operations/match-day-readiness.md).
- **OTP delivery:** two channels — `assisted` (organizer relay, launch
  default, always-on fallback) and `firebase`/Google Identity Platform
  real SMS (feature-flagged OFF; enable only with PO approval, verified
  India free-tier headroom, and an enforced spend guard — AUTH-021,
  D-017). Dev OTP stays fixed-code local-only.
- **Pricing:** confirmed account fees — viewer free, player ₹2,
  organizer ₹5 incl. tournament capability (D-019, FEE-002).
  Collection ON for account activation via cash/UPI-QR manual-verify;
  PhonePe checkout is flagged off pending merchant confirmation
  (D-018, FEE-007). Public viewing always free.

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
