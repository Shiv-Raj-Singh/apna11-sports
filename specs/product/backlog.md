---
spec: SPEC-BACKLOG
title: Prioritized Implementation Backlog
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Prioritized Implementation Backlog

Order reflects dependencies and risk, not just value. Each item lists the
requirement IDs it satisfies. Implementation starts only after spec approval.

## Epic 0 — Project skeleton

| # | Item | Requirements | Why first |
|---|---|---|---|
| 0.1 | Monorepo scaffold: pnpm, Turborepo, TS strict, lint/format, CI shell | NFR-001..006 | Everything builds on it |
| 0.2 | Postgres + Prisma base schema, migration pipeline, seed data | NFR-010 | Blocks all domains |
| 0.3 | Next.js app shell + PWA manifest + Tailwind | NFR-004 | UI surface for all features |

## Epic 1 — Identity & access

| # | Item | Requirements |
|---|---|---|
| 1.1 | OTP auth (pluggable provider, fixed OTP in dev), sessions, refresh | AUTH-001..007 |
| 1.2 | RBAC model, role assignment, tournament/team/match scoping | AUTH-008..014 |
| 1.3 | Audit history | AUTH-015..017 |

## Epic 2 — Cricket rules engine (highest-risk logic, build early)

| # | Item | Requirements |
|---|---|---|
| 2.1 | Rules config model + tennis-ball profile + validation | RULE-001..004, RULE-014 |
| 2.2 | Delivery state machine: runs, extras, wickets, rotation | RULE-005..012 |
| 2.3 | Innings/match state, end conditions, super over, ties | RULE-013, SCORE-006 |

## Epic 3 — People & tournament structure

| # | Item | Requirements |
|---|---|---|
| 3.1 | Player profiles + self-registration + approval | PLAYER-001..007 |
| 3.2 | Teams, squads, playing XI | TEAM-001..007 |
| 3.3 | Tournaments, seasons, venues, registration windows | TOURNAMENT-001..007 |
| 3.4 | Announcements | TOURNAMENT-008 |

## Epic 4 — Fixtures

| # | Item | Requirements |
|---|---|---|
| 4.1 | RR + knockout generation | FIXTURE-001..003 |
| 4.2 | Scheduling, rescheduling, conflict detection | FIXTURE-004..007 |

## Epic 5 — Live scoring (the heart)

| # | Item | Requirements |
|---|---|---|
| 5.1 | Delivery persistence model + idempotent API | SCORE-001..004 |
| 5.2 | Scoring UI: toss → playing XI → ball-by-ball | SCORE-005..008, MATCH-001..004 |
| 5.3 | Undo/correction + audit | SCORE-009..011 |
| 5.4 | Crash recovery, reconnection, scorer reassignment | SCORE-012..013, MATCH-005 |
| 5.5 | Result calculation + approval | MATCH-006..008 |
| 5.6 | Socket.IO broadcast to public | realtime spec |

## Epic 6 — Public surface

| # | Item | Requirements |
|---|---|---|
| 6.1 | Public pages: home, live/upcoming/completed, scorecard, commentary | PUBLIC-001..005 |
| 6.2 | Public profiles, teams, fixtures, shareable links | PUBLIC-006..008 |

## Epic 7 — Computed outcomes

| # | Item | Requirements |
|---|---|---|
| 7.1 | Points table + NRR | POINTS-001..006 |
| 7.2 | Stats: batting/bowling/fielding, caps, POTM | STAT-001..008 |

## Epic 8 — Hardening

Accessibility pass, performance budgets, security review, disaster-recovery
runbook, i18n extraction audit. NFR + SEC requirement set.

## Suggested MVP build order

0 → 1 → 3 → 2 → 4 → 5 → 6 → 7 → 8. (Rules engine before scoring; structure
before fixtures; scoring before anything computed from it.)
