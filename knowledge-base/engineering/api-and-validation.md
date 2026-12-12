---
article: KB-ENG-API
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
related-specs: [SPEC-API, SPEC-ERRORS]
---

# API & Validation Guidelines

- Follow [api-design spec](../../specs/api/api-design.md): `/api/v1`,
  cookie auth, cursor pagination, error contract, `Idempotency-Key`.
- Validation boundary: DTO/schema at the controller edge; services
  assume valid input but still enforce domain rules (engine validates
  separately — domain ≠ shape validation).
- Reject unknown fields; coerce nothing silently.
- Public endpoints: whitelist serializers; contract test asserts no
  non-whitelist field can appear (SEC-002).
- Breaking change policy: spec update first; prefer additive evolution;
  version the path only for true breakage.
- Error codes are API surface: add to the endpoint's documented codes,
  test against `code` not `message`.
- Swagger: generated from decorators/schemas; staging-only exposure.
