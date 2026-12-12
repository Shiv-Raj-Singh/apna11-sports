---
spec: SPEC-HLD
title: High-Level Design
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# High-Level Design

## Architecture: modular monolith

One deployable backend (`apps/api`), one frontend (`apps/web`), one
Postgres database, shared packages. Rationale: village-scale load,
solo maintainer, zero infra budget → monolith wins on simplicity,
operability and cost; module boundaries keep the microservices exit open.

```mermaid
flowchart TD
    subgraph Clients
        PWA[Next.js PWA<br/>apps/web]
        SC[Scorer UI<br/>part of web app]
        PUB[Public viewers<br/>part of web app]
    end
    subgraph Server
        API[NestJS modular monolith<br/>apps/api]
        SE[scoring-engine package<br/>pure rules logic]
        RT[Socket.IO gateway]
    end
    DB[(PostgreSQL)]
    PWA -- REST /api/v1 --> API
    SC -- REST + socket --> API
    PUB -- REST + /public socket --> RT
    API --> SE
    API --> RT
    API -- Prisma --> DB
```

## Module map (apps/api — NestJS modules)

| Module | Responsibility | Depends on |
|---|---|---|
| `auth` | OTP, sessions, role grants, scoping | — |
| `users`/`players` | profiles, registrations | auth |
| `tournaments` | lifecycle, venues, announcements | auth |
| `teams` | teams, squads, playing XI | tournaments, players |
| `fixtures` | generation, scheduling, progression | teams, tournaments |
| `matches` | match lifecycle, deliveries, audit | fixtures, scoring-engine |
| `scoring-engine` (package) | pure rules: deliveries → match state | nothing |
| `realtime` | Socket.IO gateways | matches |
| `public` | whitelist-serialized public API | read models |
| `stats` | points table, leaderboards | matches |
| `audit` | append-only audit log | — |

Module rule: cross-module calls go through service interfaces; no
reaching into another module's Prisma models.

## Data flow — scoring write (critical path)

1. Scorer UI → `POST /matches/{id}/deliveries` (idempotency key +
   expected version + JWT).
2. AuthZ: is caller the active scorer? → 403 `SCORER_SUPERSEDED` if not.
3. Transaction: check idempotency (replay → return existing) → insert
   delivery → bump match version → commit.
4. Post-commit: scoring-engine derives state → emit socket event →
   public views update.

## Key cross-cutting designs

- Delivery log = source of truth ([live-scoring](../domains/live-scoring.md)).
- Public/private serialization split (SEC-002).
- Rules profile versioning (RULE-014).
- Audit: one `audit_events` table, written in same transactions where
  feasible.

## Stack (ADRs in `decisions/adr/`)

TypeScript strict · pnpm + Turborepo · NestJS · Next.js + Tailwind ·
PostgreSQL + Prisma · Socket.IO · OpenAPI · Docker Compose (dev) ·
GitHub Actions · AWS (proposed, decision open).
