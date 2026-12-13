---
spec: SPEC-FEES
title: Fees & Pricing Layer
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [FEE]
---

# Fees & Pricing Layer

A designed-in pricing layer so a payment gateway later is a provider
swap, not a rebuild. **MVP: catalog + config exist; collection is OFF.**

## Requirements

### FEE-001 — Configurable fee catalog
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- **Description:** every chargeable action has a configurable price,
  stored per tournament (organizer-adjustable within platform bounds),
  with a platform default. Currency: INR; integer paise internally.
- **Business rules:**
  1. Fee = 0 always allowed → feature behaves as free.
  2. Price changes apply to future actions only (no retroactive fees).

### FEE-002 — Account pricing (launch catalog, confirmed)
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Confirmed by PO 2026-12-13 (D-019), replacing the ₹1/₹2/₹3
  placeholders:

| Feature | Default fee |
|---|---|
| Viewer account | ₹0 — always free |
| Player account | ₹2 |
| Organizer account | ₹5 = ₹2 base + ₹3 tournament capability (tournament creation included) |
| Team registration (per tournament) | ₹0 (folded into organizer fee) |
| Player card share/download | ₹0 (free) |
| Everything public (PUBLIC-*) | ₹0 — **always free, non-negotiable** |

- Unresolved: whether existing ₹2/₹5 should compound per additional
  tournament an organizer creates beyond the first (D-019 note).

### FEE-003 — Collection model
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Revised 2026-12-13 (D-018):** collection turns ON for account
  activation (player ₹2, organizer ₹5) and stays OFF everywhere else.
  Actions continue to carry `feeStatus` (`notApplicable | pending |
  waived | paid`); tournament-scoped fee actions remain manual/advisory
  (OQ-FEE-03) — never block a village scorer over paise.

### FEE-004 — Payment-record model (gateway-ready)
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- A `payments` record per fee action: action type, actor, tournament,
  amount, status, provider, provider_ref, audit trail — the shape a
  gateway will populate later. MVP writes manual-status records only.

### FEE-005 — Gateway integration point
- **Status:** Proposed | **Priority:** P2 | **Class:** Future Enhancement
- A `PaymentProvider` interface (initiate/verify/webhook/refund) +
  `ManualProvider` implementation now; Razorpay/UPI later = new provider,
  zero domain rework. Details: [future-modules](future-modules.md).

### FEE-006 — Free-tier boundary
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Public viewing, scorecards, tables, profiles and all PUBLIC-*
  functionality can never be gated by fees — hard rule (SEC-002 public
  surface stays open).

### FEE-007 — Payment methods for account activation
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Description:** paid-role registrations (player ₹2, organizer ₹5) are
  gated on an approved payment. Methods, in launch order:
  1. **Cash** — payer marks "I paid cash"; an admin approves (FEE-008).
     Always available, zero dependency.
  2. **Direct UPI QR** — the platform's UPI ID shown as QR + ref note;
     payer submits UTR/txn ref; an admin verifies receipt and approves.
     ₹0 to operate, manual verification.
  3. **PhonePe PG checkout** — real gateway, **feature-flagged OFF by
     default**. Enabling requires: merchant account confirmed, ₹2 UPI
     checkout verified working, fee/refund terms known, and explicit PO
     approval in D-log (D-018). Until then the flag stays off and the
     checkout UI offers methods 1–2 only.
- **Business rules:**
  1. No provider credentials or keys in the repo; all via env.
  2. Payment method is recorded on the `payments` record (FEE-004).
  3. Viewer registration never hits a payment step (FEE-006 for
     accounts too — viewers are always free).

### FEE-008 — Payment request + approval queue
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- **Description:** every paid activation creates a `payment_requests`
  row: actor, action (`account_player|account_organizer|tournament`),
  amount, method (`cash|upi_qr|phonepe`), status
  (`pending→approved|rejected`), payer-submitted ref note, approver,
  timestamps. Admin console shows the queue (ADMIN-006).
- **Business rules:**
  1. Approval activates the account (or grants tournament capability);
     rejection frees the identifier for re-payment with a reason shown
     to the payer.
  2. Duplicate pending requests for the same actor+action collapse —
     re-submitting updates the ref note rather than stacking rows.
  3. Every approve/reject is audited (AUTH-015).
- **Acceptance criteria:**
  - Given a pending cash request, when admin approves, then the account
    is `active` and the user can sign in.
  - Given rejection, when the payer looks at their status, they see the
    rejection reason and can re-submit.

### FEE-009 — Tournament-creation capability
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- The ₹3 tournament fee is folded into the organizer account price
  (FEE-002) — a `tournament:create` capability flag on the account,
  granted on approval, not a per-tournament payment at launch.

## Open questions
- ~~OQ-FEE-01: which actions are actually paid, and final prices?~~
  **Resolved 2026-12-13 (D-019):** viewer free, player ₹2, organizer
  ₹5 incl. tournament capability.
- OQ-FEE-02: who receives collected fees (platform vs organizer share)?
  (Account fees → platform owner; tournament-scoped fees TBD.)
- OQ-FEE-03: is `feeStatus=pending` blocking or advisory per action?
  (Proposed: advisory — don't block a village scorer for ₹1.)
- OQ-FEE-04: PhonePe PG onboarding — merchant account eligibility,
  whether ₹2 UPI checkouts are accepted, fee/refund terms, offer end
  date. Live checkout gated on answers (FEE-007.3, D-018).
