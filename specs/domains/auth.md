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
  password. OTP remains a supported sign-in method alongside password
  login (AUTH-019); it is no longer the only method (revised 2026-12-13,
  D-016 — "No passwords" clause removed).
- **Business rules:**
  1. OTP is 6 digits, 10-minute validity, single-use, max 5 attempts.
  2. OTP **delivery** is pluggable (channels in AUTH-021). Launch default
     is **assisted OTP**: the code is generated server-side and relayed
     to the player via the organizer's code-relay screen (AUTH-023).
     OTP semantics (expiry, attempts, single-use, hashed) are identical
     across channels — a real SMS provider is a config swap.
  3. OTP sign-in requires an existing, activated account (AUTH-018);
     it does not create accounts. Registration is the only account-
     creation path (revised — auto-create-on-first-login removed, D-016).
- **Acceptance criteria:**
  - Given an activated account's phone number, when the user requests OTP
    and enters the correct code within validity, then a session is issued.
  - Given an unregistered phone number, when the user requests OTP for
    sign-in, then the response indicates no account exists and directs
    them to registration (anti-enumeration: same externally-visible
    response shape).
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

### AUTH-018 — Registration before sign-in
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Description:** Sign-in (either method) requires an existing account
  in `active` status. Registration is the only account-creation path and
  collects: full name, mobile number, email address, and role.
- **Business rules:**
  1. Self-selectable roles at registration: **viewer, player, organizer**
     only. Scorer, captain, team owner, umpire, tournament admin and
     super admin are assigned later by organizer/admin (AUTH-009).
  2. Phone and email are unique identifiers; duplicate registration is
     rejected with a clear, field-specific error. Normalization: phone
     stored E.164 (`+91…`), email lowercased and trimmed.
  3. Mobile number is verified by OTP during registration before the
     account can activate (AUTH-021 channel selection applies).
  4. Account status: `pending` until activated; `active` can sign in;
     `suspended`/`removed` cannot (ADMIN-002). Viewers activate
     immediately (free); players/organizers activate on payment
     approval (FEE-007) or admin cash-approval (FEE-008).
  5. Password is set at registration (AUTH-019); minimum 8 characters.
- **Acceptance criteria:**
  - Given complete details + verified phone OTP + (paid role → approved
    payment), when registration completes, then the account is `active`
    and the user can sign in.
  - Given sign-in with an unregistered phone/email, then a clear
    "register first" response is returned (no account probe details).
  - Given a `pending`/`suspended` account, sign-in is rejected with a
    reason the user can act on (payment pending / contact organizer).

### AUTH-019 — Password sign-in (email or phone)
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Description:** Sign-in accepts identifier + password, where the
  identifier is an email address **or** a phone number (auto-detected).
- **Business rules:**
  1. Passwords hashed with a memory-hard function (bcrypt/argon2id);
     never stored or logged plaintext.
  2. Successful sign-in issues the same session pair as OTP sign-in
     (AUTH-002) — one session model for both methods.
  3. Wrong-password attempts are rate-limited per identifier + IP
     (SEC-004); lockout messaging is generic (no account enumeration).
  4. Suspended/pending accounts fail sign-in with actionable reason.
- **Acceptance criteria:**
  - Given correct email+password or phone+password, a session is issued.
  - Given a wrong password five times, further attempts are throttled
    and the generic failure does not reveal whether the account exists.

### AUTH-020 — Password reset via OTP
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Description:** "Forgot password" sends a 6-digit OTP to the account's
  email **or** mobile — the user picks the channel.
- **Business rules:**
  1. Reset OTP shares AUTH-001 semantics (6-digit, 10-min, single-use,
     hashed, attempt-capped) with `purpose=password_reset`.
  2. OTP verify → short-lived reset token → set new password → all
     existing sessions revoked (fresh sign-in required).
  3. Email channel uses the configured mail sender (OQ-OPS-04); mobile
     channel uses AUTH-021 selection with assisted fallback.
  4. If a channel is unavailable, the other is offered — never dead-end.

### AUTH-021 — OTP delivery channels
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Description:** `OtpSender` is pluggable per channel; selection is
  env-configured and feature-flagged.
- **Channels:**
  1. `assisted` — **launch default**. Code stored for organizer relay
     (AUTH-001.2, AUTH-023). Always available as fallback.
  2. `firebase` — real SMS via Google Identity Platform / Firebase
     phone auth. **Feature-flagged, OFF by default.** Enabling requires:
     (a) explicit PO approval in D-log, (b) verified free-tier headroom
     for Indian numbers incl. resends, and (c) an enforced spend guard
     (daily counter; auto-falls-back to `assisted` at the limit rather
     than billing). If a hard ₹0 guarantee is not possible, the channel
     stays disabled (D-017).
  3. `console` — dev only; throws under `NODE_ENV=production`
     (unchanged). `OTP_DEV_CODE` is never honored in production.
  4. `email` — registration verification over email (₹0 interim while
     phone-number verification stays parked, D-017). When the caller
     supplies a delivery email, `emailSender` is tried first; any send
     failure or missing provider config falls back to `assisted` —
     never a dead-end. The challenge stays phone-keyed so verify and
     resend semantics are unchanged; emailed codes also populate the
     assisted relay fields so the pending-codes screen works as backup
     (spam folder case). Provider order inside the channel:
     (a) `BREVO_API_KEY` → Brevo transactional HTTPS API
         (`POST api.brevo.com/v3/smtp/email`, `BREVO_SENDER` verified
         address; free plan ≈300/day — satisfies hard ₹0; HTTPS works
         on hosts that block outbound SMTP ports);
     (b) `SMTP_URL`/`SMTP_FROM` (OQ-OPS-04) where the host allows
         outbound SMTP.
- **Business rules:**
  1. The sign-in/registration UI states how the code will arrive
     (SMS vs "get a code from your organizer") before and after send —
     no misleading "check your phone" copy when assisted is active.
  2. On SMS-provider failure, quota exhaustion, or disablement, the
     user is offered assisted relay **without re-entering their number**.
  3. Channel switches never weaken OTP semantics (AUTH-001.1).
- **Acceptance criteria:**
  - Given `OTP_CHANNEL=assisted`, send-code response indicates organizer
    relay and the code lands in the pending-codes store.
  - Given `OTP_CHANNEL=firebase` with flag off/quota hit, the API falls
    back to assisted and reports `delivery=assisted` to the client.
  - Given a registration that supplies an email and a mail provider
    configured (`BREVO_API_KEY`+`BREVO_SENDER` or `SMTP_URL`), the code
    is emailed, `delivery=email`, and verify marks `emailVerifiedAt`
    (not `phoneVerifiedAt`).
  - Given no provider configured / send failing, the same registration
    falls back to assisted with the code still relayable from the
    pending-codes screen.
  - Given `NODE_ENV=production`, `OTP_DEV_CODE=123456` verifies nothing.

### AUTH-022 — (reserved)

### AUTH-023 — Organizer pending-codes screen
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Description:** The manage console shows pending OTP challenges for
  the organizer's tournament: phone (masked to last 4), 6-digit code,
  expiry countdown, and a refresh affordance. Source: `GET
  /auth/otp/pending` (already permission-gated `registration:approve`).
- **Business rules:**
  1. Codes display only until used or expired; burned codes disappear.
  2. First-organizer bootstrap: the platform admin (PO) grants the first
     organizer account directly (seeded/admin-created, ADMIN-001) — the
     bootstrap path is documented in DEPLOY.md so no chicken-and-egg
     exists at deploy time.
  3. Screen is tournament-scoped; an organizer only sees codes for
     their tournaments.
- **Acceptance criteria:**
  - Given a pending challenge, organizer sees the code within one
    refresh; after verify/expiry it is gone from the list.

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
