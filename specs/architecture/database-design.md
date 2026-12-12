---
spec: SPEC-DB
title: Database Design
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Database Design (initial)

PostgreSQL + Prisma. Naming: snake_case tables/columns, `id` PKs
(uuid), `created_at`/`updated_at` everywhere, no cascade-deletes on
historical data — soft-state (status fields) instead.

## Core ERD

```mermaid
erDiagram
    users ||--o{ role_grants : holds
    users ||--|| player_profiles : has
    users ||--o{ sessions : owns
    tournament_series ||--o{ tournaments : "has seasons"
    tournaments ||--o{ venues : uses
    tournaments ||--o{ tournament_registrations : receives
    player_profiles ||--o{ tournament_registrations : submits
    tournaments ||--o{ teams : contains
    teams ||--o{ squad_members : has
    player_profiles ||--o{ squad_members : "joins as"
    tournaments ||--o{ matches : schedules
    matches ||--o{ deliveries : "scored by"
    matches ||--o{ match_events : logs
    matches ||--o| match_results : produces
    teams ||--o{ matches : plays
    rules_profiles ||--o{ matches : governs
    audit_events }o--|| users : actor
    tournaments ||--o{ announcements : publishes
```

## Table sketch

| Table | Key columns | Notes |
|---|---|---|
| `users` | id, phone (unique), name, status | PII — restricted serializers |
| `sessions` | id, user_id, refresh_family, expires | rotation + reuse detection |
| `otp_challenges` | phone_hash, code_hash, expires, attempts | codes hashed, short-lived |
| `player_profiles` | user_id, photo_url, village, batting/bowling style, category, dob? | public subset flag per field |
| `role_grants` | user_id, role, scope_type, scope_id | scoped RBAC |
| `tournament_series` | id, name, village | recurring identity |
| `tournaments` | series_id, season, status, rules_profile_id, config jsonb (squad size, points, format) | lifecycle states |
| `venues` | tournament_id, name, locality | |
| `tournament_registrations` | tournament_id, player_id, status, reason | pending/approved/rejected |
| `teams` | tournament_id, name, code, logo, owner_id | unique name per tournament |
| `squad_members` | team_id, player_id, jersey_no, status | one team per player per tournament (unique) |
| `playing_xi` | match_id, team_id, player_id, role | locked at toss |
| `fixtures`/`matches` | tournament_id, stage, round, team_a/b, venue_id, starts_at, status, version, active_scorer_id, rules_profile_id | version = optimistic lock |
| `deliveries` | match_id, innings, over, ball, striker, non_striker, bowler, runs, extras jsonb, wicket jsonb, idempotency_key unique, undone_by | append-only |
| `match_events` | match_id, seq, type (toss/innings-break/interruption/reversal/scorer-change), payload | audit + replay |
| `match_results` | match_id, winner, margin, approved_by/at | provisional→approved |
| `points_table` / `player_match_stats` / `career_stats` | derived tables, rebuilt at approval | materialized views as real tables |
| `announcements` | tournament_id, title, body, published_at | |
| `audit_events` | actor_id, action, target, before/after jsonb, at | append-only |

## Invariants worth a constraint or index

- `deliveries.idempotency_key` UNIQUE.
- `(team_id, player_id)` unique in `squad_members`.
- `(match_id, innings, over, ball)` unique among non-undone deliveries.
- FK `matches.rules_profile_id` — rules pinned per match (RULE-014).
- Index `deliveries(match_id)`, `match_events(match_id, seq)`,
  `role_grants(user_id, scope_type, scope_id)`.

## Migration approach

Prisma Migrate; every migration reviewed (Vikram checklist), reversible
where feasible, zero-downtime ordering for any deployed environment:
expand → migrate → contract.
