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

### FEE-002 — Placeholder pricing (launch catalog)
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- Deliberately cheap placeholders (D-012) — real pricing decided later:

| Feature | Default fee |
|---|---|
| Player registration (per tournament) | ₹1 |
| Team registration (per tournament) | ₹2 |
| Tournament creation (per tournament) | ₹3 |
| Player card share/download | ₹0 (free) |
| Everything public (PUBLIC-*) | ₹0 — **always free, non-negotiable** |

- **Open Question** OQ-FEE-01: confirm which actions are paid vs free
  and at what price before any collection is enabled.

### FEE-003 — Collection disabled in MVP
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- No payment gateway in MVP. The catalog exists in data + config; actions
  carry a `feeStatus` (`notApplicable | pending | waived | paid`) that
  stays `notApplicable`/manual until a gateway lands. Organizer may mark
  `waived`/`paid` manually (covers cash-on-ground reality, audited).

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

## Open questions
- OQ-FEE-01: which actions are actually paid, and final prices?
- OQ-FEE-02: who receives collected fees (platform vs organizer share)?
- OQ-FEE-03: is `feeStatus=pending` blocking or advisory per action?
  (Proposed: advisory — don't block a village scorer for ₹1.)
