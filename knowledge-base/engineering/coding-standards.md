---
article: KB-ENG-CODING
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
related-specs: [SPEC-NFR, SPEC-HLD]
---

# Coding Standards

## TypeScript

- `strict: true`, no `any` without `// why:` justification comment.
- Prefer `type` for unions/intersections, `interface` for object contracts.
- No non-null `!` in domain code — narrow explicitly.
- Errors: typed `DomainError` with stable `code`; never stringly-typed.

## Backend (NestJS)

- Controller → service → repository layering; controllers never contain
  business logic.
- One exception filter maps `DomainError` → error contract
  ([error-handling](../../specs/cross-cutting/error-handling.md)).
- Guards enforce authN+authZ; decorators declare `resource:action`.
- Transactions via Prisma `$transaction` — every multi-write path.
- DTOs: separate request/response types; `/public/**` DTOs are a
  distinct whitelist-only namespace (SEC-002).

## Frontend (Next.js + Tailwind)

- Mobile-first; scorer UI components are large-target, low-text.
- Server components default; client components only where interactive.
- All copy through i18n message catalogs (NFR-008) — no inline strings.
- Optimistic UI forbidden in scoring write path — pending ≠ confirmed.
- Data fetching: typed API client generated from OpenAPI where feasible.

## Naming

- DB: snake_case; TS: camelCase vars, PascalCase types; files kebab-case.
- Requirement IDs in code only where traceability matters (tests, guards).

## Forbidden

`console.log` in committed code (use logger), `Date.now()` in domain
logic (inject clock in engine), secrets/PII in logs or commits.
