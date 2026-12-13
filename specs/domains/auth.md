---
spec: SPEC-AUTH
title: Authentication & Authorization
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [AUTH]
---

# Authentication & Authorization

## Roles

| Role | Scope | Notes |
|---|---|---|
| Super Admin | global | Platform operator (PO/developer). Everything. |
| Tournament Admin | tournament | Manages a tournament end-to-end. |
| Organizer | tournament | Operational head; approves registrations, assigns scorers. MVP treats Organizer ≈ Tournament Admin — see OQ-AUTH-01. |
| Team Owner | team | Owns team, manages squad. |
| Captain | team + match | Sets playing XI. |
| Scorer | match | One active scorer per match; writes deliveries. |
| Umpire | match | Read + confirm match events (MVP: advisory role, no scoring writes). |
| Player | self | Own profile, registrations, stats. |
| Public Viewer | — | Unauthenticated; public data only. |

Multiple roles per user is required (AUTH-008): an organizer can also be a
player and a scorer.

## Requirements

### AUTH-001 — Phone OTP registration/login
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Actors:** Player, any future user
- **Description:** Users authenticate with mobile number + one-time
  password. No passwords.
- **Business rules:**
  1. OTP is 6 digits, 10-minute validity, single-use, max 5 attempts.
  2. OTP **delivery** is pluggable. For the ₹0 first deployment (D-010),
     no SMS provider is affordable — launch uses **assisted OTP**: the
     code is generated server-side and relayed to the player via the
     organizer's dashboard (in person or organizer's WhatsApp).
     OTP semantics (expiry, attempts, single-use, hashed) are identical —
     a real SMS provider is a config swap later. Pending OQ-OPS-02.
  3. First verified login creates the user account with role Player.
- **Acceptance criteria:**
  - Given a new phone number, when the user requests OTP and enters the
    correct code within validity, then an account is created and a session
    is issued.
  - Given 5 wrong OTP attempts, when another attempt arrives, then the OTP
    is invalidated and a new one must be requested.
  - Given a verified request, when OTP is re-requested, then the previous
    code is invalidated.
- **Edge cases:** reused numbers, OTP replay, resend rate limiting (SEC-004).

### AUTH-002 — Session model
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Description:** Short-lived access token (15 min) + rotating refresh
  token in httpOnly, SameSite=Lax cookies. Refresh rotation detects reuse.
- **Acceptance criteria:**
  - Given a valid session, when the access token expires, then refresh
    issues a new pair and rotates the refresh token.
  - Given a reused (already-rotated) refresh token, when presented, then
    the whole session family is revoked (theft detection).

### AUTH-003 — Logout and session termination
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Revokes the refresh family. "Log out of all devices" supported.

### AUTH-004 — Public access without login
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- All endpoints/pages under the public surface (PUBLIC-*) require no auth.
See [public-experience](public-experience.md).

### AUTH-005 — Profile fields required at first login
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- After first OTP login, user completes minimal profile (name, village)
  before player registration actions.

### AUTH-006 — OTP delivery failure handling
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Provider failure returns a clear retryable error; no partial account
  creation; failure events logged without the code itself. In assisted-OTP
  mode (OQ-OPS-02), the "provider" is the organizer dashboard — failure =
  code not yet displayed; player retries the request.

### AUTH-007 — Account deactivation
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- User or Super Admin can deactivate; sessions revoked; historical scoring
  and stats data retained (integrity of records) but profile hidden
  publicly. **Open Question:** deletion vs anonymization policy — OQ-AUTH-02.

### AUTH-008 — Multiple roles per user
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- A user can hold any combination of roles simultaneously; each role
  assignment is scoped (global / tournament / team / match / self).

### AUTH-009 — Role assignment
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Super Admin assigns Tournament Admin/Organizer. Organizer assigns
  Team Owner/Captain/Scorer/Umpire within their tournament. Every
  assignment is audited (AUTH-015).

### AUTH-010 — Tournament-scoped permissions
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Tournament-scoped roles grant rights only within that tournament.
  Tournament Admin of tournament A has zero rights in tournament B.

### AUTH-011 — Team-scoped permissions
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Team Owner/Captain rights apply only to their team within the tournament.

### AUTH-012 — Match-scoped permissions
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Scorer/Umpire rights apply to specific matches only.

### AUTH-013 — Permission model
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Authorization = union of role permissions, each constrained by scope.
  Server-side enforcement on every request; UI hides but never protects.
- Permission granularity: `resource:action` (e.g. `delivery:create`,
  `registration:approve`, `fixture:update`) evaluated against scope.

### AUTH-014 — Scorer assignment and reassignment
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Business rules:**
  1. Exactly one active scorer per match.
  2. Organizer (or Tournament Admin) may reassign mid-match.
  3. Reassignment is an audited handoff; the previous scorer's write
     access ends immediately upon reassignment.
  4. New scorer loads latest confirmed match state before first delivery.
- **Acceptance criteria:**
  - Given scorer A active and a reassignment to B, when B opens the match,
    then B sees the confirmed scorecard and A's subsequent writes are
    rejected with `SCORER_SUPERSEDED`.

### AUTH-015 — Administrative audit history
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Every privileged action (role grant/revoke, approval, override,
  reassignment, result approval, correction) is recorded: actor, action,
  target, before/after where meaningful, timestamp. Immutable log.

### AUTH-016 — Override actions
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Organizer/Admin overrides (e.g. correcting a score without scorer UI)
  are allowed but always audited and visible in match history.

### AUTH-017 — Account management
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- User can view sessions, revoke sessions, update non-identity profile
  fields; phone number change requires re-verification.

## Role–permission matrix (MVP)

| Capability | Public | Player | Captain | Team Owner | Scorer | Umpire | Organizer | T.Admin | S.Admin |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| View public content | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Register as player | — | ✓ | ✓ | ✓ | — | — | ✓ | ✓ | ✓ |
| Approve registrations | — | — | — | — | — | — | ✓ | ✓ | ✓ |
| Manage own team/squad | — | — | △ | ✓ | — | — | ✓ | ✓ | ✓ |
| Set playing XI | — | — | ✓ | ✓ | ✓* | — | ✓ | ✓ | ✓ |
| Record deliveries | — | — | — | — | ✓* | — | — | ✓ | ✓ |
| Reassign scorer | — | — | — | — | — | — | ✓ | ✓ | ✓ |
| Manage fixtures | — | — | — | — | — | — | ✓ | ✓ | ✓ |
| Approve result | — | — | — | — | — | △ | ✓ | ✓ | ✓ |
| Manage tournament | — | — | — | — | — | — | ✓ | ✓ | ✓ |
| Grant tournament roles | — | — | — | — | — | — | △ | ✓ | ✓ |
| Grant global roles | — | — | — | — | — | — | — | — | ✓ |

✓ = allowed, △ = limited/secondary, ✓* = only while designated active
scorer for that match, — = denied. For "Set playing XI" the scorer's
window additionally closes at the first delivery — post-lock changes
are organizer/admin only (MATCH-002).

## Open questions
- OQ-AUTH-01: merge Organizer into Tournament Admin, or keep distinct? (Proposed: keep — organizer is operational, admin is full control.)
- OQ-AUTH-02: account deletion policy — hard delete vs anonymize PII while keeping stats.
