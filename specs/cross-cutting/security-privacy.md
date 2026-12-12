---
spec: SPEC-SECURITY
title: Security & Privacy
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [SEC]
---

# Security & Privacy Requirements

Small public product, but it holds personal data (phone numbers, photos)
of rural users — seriousness is not optional.

## Requirements

### SEC-001 — Server-side authorization everywhere
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Every non-public request authorized server-side by role + scope
  (AUTH-013). UI hiding is UX, never security. Object-level checks:
  "your team's squad," not just "some team's squad."

### SEC-002 — Public serializers are whitelists
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Public endpoints serialize from explicit field whitelists. Phone
  numbers, DOB, auth internals, audit data, rejection internals can never
  reach public responses — verified by contract tests (test-strategy).

### SEC-003 — OTP protections
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Rate limit per number and per IP (e.g. 3 sends/10 min); 5 attempt cap;
  codes hashed at rest; never logged; 10-min expiry; single-use.

### SEC-004 — General rate limiting
- **Status:** Proposed | **Priority:** P1 | **Class:** Confirmed
- Sensitive write endpoints (registration, scoring, announcements) rate
  limited; public reads cached not limited aggressively.

### SEC-005 — Credential & secret hygiene
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- No secrets in repo; env-based config; secret scanning in CI;
  fixed dev OTP is a dev-only code path, disabled outside local.

### SEC-006 — Audit integrity
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Audit log entries are append-only, include actor+timestamp, and are
  retained at least as long as the tournament data they describe.

### SEC-007 — Transport & session security
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- HTTPS only in any deployed environment; Secure+httpOnly+SameSite
  cookies; refresh rotation with reuse detection (AUTH-002).

### SEC-008 — Upload safety
- **Status:** Proposed | **Priority:** P1 | **Class:** Confirmed
- Photo uploads: type/size validation, re-encoding, no execution,
  random filenames.

### SEC-009 — Data minimization
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- Collect only what features use (PLAYER-009 split). No analytics on
  public pages beyond aggregate counts in MVP (no third-party trackers).

### SEC-010 — Input validation
- **Status:** Proposed | **Priority:** P0 | **Class:** Confirmed
- All input validated server-side via schema (zod/class-validator per
  api-design conventions); parameterized queries via Prisma; XSS-safe
  rendering (React escaping + sanitize any rich text).

## Privacy stance

- Phone numbers are identity, not content — never public, never in URLs.
- Photos of minors possible → player photos are public (they're the
  product's point) but profiles collect minimal personal data beyond that.
- Deletion/anonymization policy: OQ-AUTH-02.
