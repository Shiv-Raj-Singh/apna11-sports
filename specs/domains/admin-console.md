---
spec: SPEC-ADMIN
title: Platform Admin Console & Visitor Analytics
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-13
domains: [ADMIN, ANLY]
---

# Platform Admin Console & Visitor Analytics

The platform owner (Super Admin, AUTH roles table) operates the whole
product from one console: accounts, roles, approvals, and traffic
visibility. Everything here is `superAdmin`-gated server-side; the UI
only hides — it never protects (AUTH-013).

## Requirements

### ADMIN-001 — User management CRUD
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Description:** admin can list, search, read, and create accounts.
- **Business rules:**
  1. List paginated; search by name (partial), phone (exact/normalized),
     email (exact/normalized); filter by status and role.
  2. Admin-created accounts bypass payment (admin is the approval) but
     still require unique phone+email (ADMIN-007) and get an initial
     password to share (ADMIN-004).
  3. Admin can create accounts in any role — including assigning
     scorer/organizer/tournamentAdmin immediately (AUTH-009) — which is
     also the documented first-organizer bootstrap (AUTH-023.2).

### ADMIN-002 — Suspend / activate / remove
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- `active ↔ suspended` toggle and `removed` end-state. Suspended and
  removed accounts cannot sign in and their sessions are revoked
  immediately (AUTH-002 family revoked). Removal preserves scoring and
  stats records (AUTH-007) — it is a status, not a hard delete.
  Every transition is audited (AUTH-015) with reason.

### ADMIN-003 — Role management
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Admin can grant/revoke any role on any user at any scope, and change
  a user's self-declared role intent (e.g. viewer → player — which
  creates the corresponding payment request unless admin waives).
  Grants/revokes audited (AUTH-015); permission model unchanged
  (AUTH-013 — grants evaluated per request).

### ADMIN-004 — Password reset & share
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Admin sets a user's password directly (for accounts they created or
  recovery cases) — entered once by admin, never echoed back, marked
  `mustChange` so the user is forced through a set-new-password step on
  first sign-in. Sessions revoked on reset. Admin never sees existing
  passwords (hash-only storage, AUTH-019.1).

### ADMIN-005 — Invites
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Admin invites by phone or email: creates a `pending` account and an
  invite code/link (short-lived); the invitee completes registration
  (details + password + phone verification) — skipping payment if admin
  marked the invite fee-waived.

### ADMIN-006 — Approvals queue
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- One queue listing pending `payment_requests` (FEE-008): payer identity,
  role/action, method, submitted ref note, age. Approve → activates
  account/capability; reject → reason required, payer sees it. Both
  audited. Also surfaces pending tournament registrations for context
  (read-only link into the organizer flow).

### ADMIN-007 — Identity uniqueness
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Phone (E.164 normalized) and email (lowercased, trimmed) are unique
  across all accounts including `pending`/`suspended`; enforced at the
  database (unique constraints) and surfaced as field-specific errors
  (AUTH-018.2). `removed` accounts hold their identifiers for audit
  integrity (a removed email/phone cannot silently become a new account
  without admin action — OQ-ADMIN-01).

### ANLY-001 — Visitor logging
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- **Description:** every unauthenticated request to the web surface is
  logged: timestamp, path, IP (as seen, incl. `x-forwarded-for` first
  hop), user-agent, referrer. Geo lookup from IP uses a free resolver
  (e.g. ip-api) opportunistically — failure stores null, never blocks
  the request.
- **Business rules:**
  1. Logged server-side on page/API requests only (static assets and
     socket frames excluded); sampling ok under load (NFR-011).
  2. Retention capped (rolling 90 days) — analytics, not surveillance;
     no auth cookies or bodies logged (SEC-001).
  3. Anonymous visitors are deduplicated for counts (IP+UA daily
     bucket); individual page views still listed.

### ANLY-002 — Visitor analytics view
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Admin sees: total visits, unique visitors (daily bucket), top pages,
  registered-vs-anonymous split, recent visit list (time, path,
  IP/location, device guess from UA). Purpose: "how many people saw my
  site without registering" — adoption signal for a village product.

## Open questions
- OQ-ADMIN-01: after removal, can the same phone/email re-register?
  (Proposed: admin-only restore or release.)
- OQ-ADMIN-02: visitor IP geo source — ip-api (free, HTTP only) vs
  bundled GeoLite2 (free, offline, attribution line required).
