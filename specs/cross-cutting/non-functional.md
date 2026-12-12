---
spec: SPEC-NFR
title: Non-Functional Requirements
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [NFR]
---

# Non-Functional Requirements

Scale context: MVP targets village-scale — hundreds of concurrent viewers
per match, tens of matches per day at most. Design for that; don't
over-build.

## Requirements

### NFR-001 — TypeScript strict mode
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- `strict: true` everywhere; no `any` in domain code without justification.

### NFR-002 — Mobile-first responsive
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- All views designed 360px-wide first; usable on low-end Android.

### NFR-003 — Performance budgets
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Public page first load ≤ 3 s on throttled 3G; API p95 ≤ 300 ms for
  reads, ≤ 500 ms for scoring writes; live scorecard payload ≤ 50 KB;
  socket latency ground→viewer ≤ 5 s.

### NFR-004 — Installable PWA
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Web app installable (manifest, service worker, offline shell). App-like
  experience without an app store.

### NFR-005 — Availability target
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- MVP: single-region, single-instance acceptable; scoring tolerates
  backend restart via client pending-queue + server persistence. Formal
  SLA deferred to hosting decision.

### NFR-006 — Maintainability
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Modular monolith with enforced module boundaries; scoring engine is a
  pure dependency-free package; cyclomatic complexity and file-size
  budgets enforced by lint.

### NFR-007 — Testability
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Business rules must be unit-testable without I/O; coverage targets in
  [test-strategy](../testing/test-strategy.md).

### NFR-008 — Internationalization readiness
- **Status:** Approved | **Priority:** P1 | **Class:** Confirmed
- All UI copy externalized; English source strings; no string
  concatenation for sentences; number/date formatting via locale APIs.
  Hindi translation is Phase 2 content work.

### NFR-009 — Low-bandwidth tolerance
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Pagination on lists, image compression, no autoplay media, socket
  fallback to polling, minimal JS bundle on public pages.

### NFR-010 — Data durability
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- Postgres with daily backups minimum (see
  [disaster-recovery](../operations/disaster-recovery.md)); scoring log
  is the crown jewel — never soft-deleted.

### NFR-011 — Scalability path
- **Status:** Approved | **Priority:** P2 | **Class:** Confirmed
- Single Node process + Postgres now; documented scaling path (read
  replicas, socket Redis adapter, horizontal API) in
  [deployment-strategy](../operations/deployment-strategy.md). Design
  must not block that path.

### NFR-012 — Zero recurring cost for first deployment
- **Status:** Approved | **Priority:** P0 | **Class:** Confirmed
- The first deployed environment must run entirely on personal free
  tiers: ₹0 recurring, no payment methods attached, no auto-upgrade or
  billable-overage paths enabled (D-010). Degradation/suspension at
  limits is acceptable; surprise billing is not. Verified provider limits
  and at-limit behaviour are documented in
  [deployment-strategy](../operations/deployment-strategy.md).
