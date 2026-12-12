---
spec: SPEC-API
title: API Design & Initial Contract Surface
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# API Design

## Conventions

- REST over HTTPS, JSON, versioned `/api/v1`.
- NestJS: controllers thin; validation via DTO + class-validator (or zod
  schemas — decision OQ-API-01, proposed zod shared with web).
- Auth: httpOnly cookie session (AUTH-002); public routes under
  `/api/v1/public/**` never require auth and use whitelist serializers.
- Errors: [error-handling](../cross-cutting/error-handling.md) contract.
- Pagination: cursor-based (`?cursor=&limit=`, default 20, max 100).
- Idempotency: mutating POSTs in scoring take `Idempotency-Key` header
  or body field (SCORE-002).
- OpenAPI/Swagger generated from code, published at `/api/docs` (authed
  staging only — not public).

## Initial contract surface (endpoint sketch — LLD detail in
## specs/architecture/lld.md)

| Area | Endpoint sketch | Auth |
|---|---|---|
| Auth | `POST /auth/otp/request`, `POST /auth/otp/verify`, `POST /auth/refresh`, `POST /auth/logout` | public |
| Me | `GET/PATCH /me`, `GET /me/sessions`, `DELETE /me/sessions/{id}` | user |
| Players | `GET/POST /players`, `GET/PATCH /players/{id}`, `GET /players/{id}/card` | mixed |
| Registrations | `POST /tournaments/{id}/registrations`, `GET/PATCH /registrations/{id}` | user / organizer |
| Teams | `POST /tournaments/{id}/teams`, `GET/PATCH /teams/{id}`, `PUT /teams/{id}/squad` | owner/organizer |
| Tournaments | `POST /tournaments`, `GET/PATCH /tournaments/{id}`, announcements CRUD | mixed |
| Fixtures | `POST /tournaments/{id}/fixtures:generate`, `PATCH /fixtures/{id}`, `POST /fixtures/{id}:publish` | organizer |
| Scoring | `POST /matches/{id}/deliveries`, `POST /matches/{id}/undo`, `POST /matches/{id}/toss`, `POST /matches/{id}/playing-xi`, `POST /matches/{id}/result:approve`, `GET /matches/{id}/state?version=` | scorer/organizer |
| Public | `GET /public/home`, `GET /public/matches/{id}`, `GET /public/matches/{id}/commentary`, `GET /public/tournaments/{id}/table`, `GET /public/players/{id}`, `GET /public/leaderboards` | none |
| Realtime | Socket.IO `/public`, `/scorer` namespaces | mixed |
| Ops | `GET /health`, `GET /ready` | infra |

## Contract governance

- API changes are spec-visible: breaking changes require spec update +
  version negotiation; additive changes allowed with changelog note.
- Public `GET`s must be ETag-cacheable where possible.
- Response DTOs for `/public/**` are compile-time separate types from
  internal DTOs (SEC-002 enforcement).
