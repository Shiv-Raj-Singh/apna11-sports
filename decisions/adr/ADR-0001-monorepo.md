# ADR-0001 — Monorepo with pnpm + Turborepo

- **Status:** Proposed (D-007) | **Date:** 2026-12-12

## Context

API, web app, scoring engine and shared types must evolve together;
one developer maintains all of it.

## Decision

Single repo: `apps/api` (NestJS), `apps/web` (Next.js), `packages/`
(scoring-engine, shared-types, config). pnpm workspaces + Turborepo
orchestration.

## Alternatives considered

- Polyrepo: version-skew pain for a solo maintainer; rejected.
- Nx: heavier than needed; Turborepo suffices.

## Consequences

Shared TS config + types across web/api; one CI pipeline; scoring-engine
usable by both (server + future offline client).
