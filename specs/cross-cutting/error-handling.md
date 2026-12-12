---
spec: SPEC-ERRORS
title: Error Handling Standards
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Error Handling Standards

## API error contract

All non-2xx responses use one shape:

```json
{
  "error": {
    "code": "VERSION_CONFLICT",
    "message": "Match state changed; reload latest score.",
    "details": { "currentVersion": 42 },
    "traceId": "req_01J..."
  }
}
```

- `code`: stable, SCREAMING_SNAKE, documented per endpoint — clients and
  tests branch on `code`, never on `message` text.
- `message`: human-readable English; UI may localize later.
- `traceId`: correlation id logged server-side, shown in support flows.

## Status mapping

| HTTP | Use for |
|---|---|
| 400 | Validation failure (details = field errors) |
| 401 | Not authenticated |
| 403 | Authenticated but not permitted (incl. `SCORER_SUPERSEDED`) |
| 404 | Not found / not visible |
| 409 | State conflicts (version, idempotency replay handled separately) |
| 422 | Domain rule violation (e.g. squad limit, bowler over limit) |
| 429 | Rate limited (include `Retry-After`) |
| 5xx | Server fault — generic message only, never internals |

## Client behaviour standards

- Retryable codes (network fail, 5xx, 429 w/ Retry-After) → bounded retry
  with jitter; scoring retries are idempotent by design.
- Non-retryable (4xx domain) → surface message, offer corrective action.
- Scoring UI never silently swallows errors — a lost delivery is worse
  than an annoying dialog.

## Server standards

- Domain errors are typed (`DomainError` + code), mapped at the HTTP
  boundary once — no try/catch soup per route.
- Unexpected errors → 500 + error-level log with traceId + stack.
- Never leak stack/SQL/PII in responses.
