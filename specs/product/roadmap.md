---
spec: SPEC-ROADMAP
title: Product Roadmap
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Product Roadmap

```mermaid
flowchart LR
    P0["Phase 0<br/>Spec foundation (this phase)"] --> P1["Phase 1<br/>MVP"]
    P1 --> P2["Phase 2<br/>Hardening & reach"]
    P2 --> P3["Phase 3<br/>Growth"]
    P3 --> P4["Phase 4<br/>Platform"]
```

## Phase 0 — Foundation (current)

Documentation-only: specs, KB, personas, traceability, workflow. Exit:
PO approves specs. **No code.**

## Phase 1 — MVP (single tournament)

Scope: [mvp-scope.md](mvp-scope.md). One organizer, one tournament, one
village. Tennis-ball profile. Connectivity-tolerant scoring (not full
offline).

## Phase 2 — Hardening & reach

- Full offline-first scoring with local queue + sync + conflict resolution
- Hindi UI (translation assets; architecture already i18n-ready)
- Push notifications (score alerts, result)
- Multi-scorer or scorer+umpire concurrent roles if tournaments demand it
- Group-stage formats, qualifiers/eliminators, multiple grounds live
- Enhanced stats: rankings, MVP, player of tournament
- Auction module (optional per tournament)

## Phase 3 — Growth

- Multiple concurrent tournaments / organizers / villages
- Season management, tournament history and archives
- Payments: entry fees, sponsorship, prize tracking
- WhatsApp integration for announcements
- Photo galleries, match highlights

## Phase 4 — Platform

- Native apps (React Native / Expo) if usage justifies
- Additional sports via the pluggable rules-engine pattern
- YouTube live streaming integration
- Advanced analytics

## Triggers between phases

Not date-driven — evidence-driven: a real tournament completed, N
tournaments requesting a feature, demonstrated connectivity failures in
the field (which would pull full offline scoring forward). The decision
log records each phase-gate decision.
