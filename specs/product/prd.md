---
spec: SPEC-PRD
title: Product Requirements Document
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Product Requirements Document

## 1. Problem

Grassroots cricket tournaments in India run on paper scorebooks, WhatsApp
announcements and memory. Consequences: lost scorecards, disputed results,
no player history, no visibility beyond the ground, and heavy manual work
for organizers.

## 2. Goals

| Goal | Measure |
|---|---|
| Scoring at the ground in real time | Ball recorded < 3 s on 3G; zero confirmed deliveries lost |
| Public visibility without friction | Any match reachable via shareable link, no login |
| Permanent player identity | Career stats survive across tournaments/seasons |
| Organizer self-service | Full tournament lifecycle without developer help |

## 3. Scope summary

| Module | Spec | MVP? |
|---|---|---|
| Auth & RBAC (OTP, scoped roles) | [domains/auth.md](../domains/auth.md) | Yes |
| Player management | [domains/players.md](../domains/players.md) | Yes |
| Tournaments & seasons | [domains/tournaments.md](../domains/tournaments.md) | Yes |
| Teams & squads | [domains/teams.md](../domains/teams.md) | Yes |
| Cricket rules engine | [domains/cricket-rules.md](../domains/cricket-rules.md) | Yes |
| Fixtures & scheduling | [domains/fixtures.md](../domains/fixtures.md) | Yes (RR + knockout) |
| Live scoring | [domains/live-scoring.md](../domains/live-scoring.md) | Yes |
| Public viewer surface | [domains/public-experience.md](../domains/public-experience.md) | Yes |
| Statistics | [domains/statistics.md](../domains/statistics.md) | Yes (basic set) |
| Points table (NRR) | [domains/points-table.md](../domains/points-table.md) | Yes |
| Auction | [domains/auction.md](../domains/auction.md) | Optional module |
| Payments, notifications, multi-sport, native apps, Hindi UI | [domains/future-modules.md](../domains/future-modules.md) | No |

## 4. Non-goals for MVP

DLS/rain-rule calculations, concurrent multi-scorer editing, full
offline-first scoring sync (Phase 2 — see [offline-sync](../cross-cutting/offline-sync.md)),
live streaming, and anything listed in future-modules.

## 5. Primary actors

Nine roles — see [auth spec](../domains/auth.md) for the permission
matrix: Super Admin, Tournament Admin, Organizer, Team Owner, Captain,
Scorer, Umpire, Player, Public Viewer (unauthenticated).

## 6. Assumptions

- First deployments serve a single organizer, single tournament, single
  village — the data model carries tournament/village/season scoping so
  growth does not require schema redesign.
- Tennis-ball cricket is the default playing profile; exact defaults are
  [open questions](../../decisions/open-questions.md).
- One active scorer per match.

## 7. Success definition for MVP

A complete real tournament — registration through final points table —
run end-to-end on the platform by a non-technical organizer, with the
public able to follow every ball live.
