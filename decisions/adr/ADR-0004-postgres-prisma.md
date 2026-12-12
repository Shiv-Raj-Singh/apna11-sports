# ADR-0004 — PostgreSQL + Prisma

- **Status:** Proposed (D-007) | **Date:** 2026-12-12

## Context

Highly relational domain (tournaments→teams→matches→deliveries), strong
integrity needs (append-only logs, unique idempotency keys, FKs), and a
solo maintainer who wants typed, migration-managed access.

## Decision

PostgreSQL, Prisma ORM + Migrate. Append-only tables enforced by
convention + review; derived stats as materialized tables.

## Alternatives considered

- MongoDB: weaker fit for relational integrity + reporting.
- Drizzle: viable alternative; Prisma chosen for maturity/tooling.

## Consequences

Type-safe queries, audited migrations, trivial replay/recompute jobs.
Watch-out: Prisma doesn't enforce append-only — tests + review do.
