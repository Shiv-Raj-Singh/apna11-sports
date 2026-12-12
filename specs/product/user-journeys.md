---
spec: SPEC-JOURNEYS
title: User Journeys
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# User Journeys

Key end-to-end flows. Requirement IDs link journeys to specs.

## J1 — Organizer runs a tournament

```mermaid
flowchart TD
    A[Sign up via OTP] --> B[Create tournament + rules profile]
    B --> C[Open registration window]
    C --> D[Approve players and teams]
    D --> E[Generate fixtures]
    E --> F[Assign scorers per match]
    F --> G[Monitor live + handle interruptions]
    G --> H[Approve match results]
    H --> I[Points table + stats publish automatically]
```

TOURNAMENT-001..008, PLAYER-004, TEAM-002, FIXTURE-001..005, AUTH-015, MATCH-007.

## J2 — Player joins

OTP signup → create profile (photo, village, styles) → apply to a
tournament → organizer approves → added to a team squad → picked in
playing XI → career stats accumulate.

AUTH-001, PLAYER-001..006, TEAM-004.

## J3 — Scorer scores a match (the critical path)

```mermaid
sequenceDiagram
    participant S as Scorer phone
    participant API
    participant DB
    participant P as Public viewers
    S->>API: open match (toss, squads locked)
    loop each ball
        S->>API: record delivery (idempotency key)
        API->>DB: append delivery, version++
        API-->>S: confirmed state
        API-->>P: broadcast update
    end
    Note over S,API: crash / network drop
    S->>API: reconnect → fetch confirmed state
    S->>API: retry pending deliveries only
```

SCORE-001..013, MATCH-001..008, REALTIME spec.

## J4 — Public viewer follows

Receives link → opens live match → scorecard + commentary update in
real time → checks points table → shares link onward. No login at any
step. PUBLIC-001..008.

## J5 — Scorer handoff mid-match

Scorer's phone dies → organizer reassigns scorer role to another person
→ handoff recorded → old scorer loses write access → new scorer loads
confirmed state and continues. AUTH-014, MATCH-005, SCORE-012.

## J6 — Result dispute

Spectator claims wrong total → organizer reviews delivery-by-delivery
audit history → correction via scorer undo/correction flow or admin
override with audit entry → result re-approved → table/stats recompute.
SCORE-010..011, MATCH-007, AUTH-016.
