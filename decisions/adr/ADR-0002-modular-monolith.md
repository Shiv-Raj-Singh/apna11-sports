# ADR-0002 — Modular Monolith (NestJS), not microservices

- **Status:** Proposed (D-007) | **Date:** 2026-12-12

## Context

Village-scale load, zero infra budget, one maintainer. Microservices add
deploy/network/failure complexity with no matching need.

## Decision

One NestJS deployable with hard module boundaries (service interfaces,
no cross-module Prisma). Scoring logic lives in a pure package so the
"extract to a service" path stays open if ever needed.

## Alternatives considered

- Microservices/serverless-per-module: rejected — premature.
- Express/Koa: NestJS's module + DI + guard model fits RBAC and
  audit requirements out of the box.

## Consequences

Simple deploys and debugging; boundaries enforced by convention + lint;
module extraction cost deferred but not blocked.
