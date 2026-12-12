---
spec: SPEC-TESTING
title: Testing Strategy & Quality Gates
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Testing Strategy

## Pyramid

```mermaid
flowchart TD
    E2E["E2E (Playwright)<br/>critical journeys only"]
    INT["Integration/API tests<br/>(NestJS + test DB)"]
    UNIT["Unit tests<br/>(Vitest/Jest — engine pure)"]
    UNIT --> INT --> E2E
```

## Test types

| Type | Tooling (proposed) | Scope |
|---|---|---|
| Unit | Vitest | scoring-engine (exhaustive), pure logic, utils |
| API/integration | Jest + supertest + test Postgres | every endpoint: auth, validation, errors, authZ |
| Contract | OpenAPI schema tests + public-serializer whitelist tests | SEC-002 enforcement |
| E2E | Playwright | J1–J6 journeys, mobile viewport emulation |
| Concurrency | targeted integration tests | duplicate delivery, version conflict, scorer reassignment |
| Resilience | chaos-style integration tests | process kill mid-write, dependency outage, reconnect/resync, reconciliation repair (RES-*) |
| Logging | assertions on emitted events | self-healing + business events are logged, secrets absent (LOG-*) |
| Accessibility | axe in E2E | public pages WCAG AA basics |

## Coverage targets (risk-based, not blanket)

| Area | Target | Rationale |
|---|---|---|
| `scoring-engine` | ≥ 95% lines, all edge cases from cricket-rules.md | correctness is the product |
| `auth`/RBAC | ≥ 90% | security-critical |
| `matches` write path | ≥ 90% | data integrity |
| stats/points computation | ≥ 90% | credibility-critical |
| other API modules | ≥ 70% | |
| web UI components | focused E2E > unit coverage | |

## Quality gates by stage

| Gate | Checks | Blocker? |
|---|---|---|
| Dev (pre-PR) | lint, format, typecheck, unit tests, affected integration tests | yes |
| PR/CI | all of the above + full integration, build, migration check, secret scan, dependency audit, traceability check | yes |
| QA (Kavya) | requirement-mapped scenarios, edge cases, permissions matrix, concurrency, mobile viewport, regression | yes — sign-off |
| Review (Vikram) | architecture, migration safety, API compat, coverage evidence, QA report | yes — approval |
| Staging | deploy + smoke suite (health, public page, score a test ball) | yes |
| Production | PO approval + smoke + rollback plan ready | yes |

## Requirement traceability in tests

Test names carry requirement IDs: `SCORE-002_retries_do_not_duplicate`.
The traceability generator (see `traceability/README.md`) links tests →
requirements; CI flags approved requirements with zero linked tests.

## Non-negotiables

- Tests assert spec acceptance criteria — Kavya derives tests from specs,
  never from implementation (skill restriction).
- No skipped/quarantined tests without a logged issue.
- A bug fix = failing test first, then fix.
