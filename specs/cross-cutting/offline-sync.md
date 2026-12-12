---
spec: SPEC-OFFLINE
title: Offline Tolerance & Synchronization
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Offline Tolerance & Synchronization

## Two distinct levels — do not conflate

| Level | Scope | Phase |
|---|---|---|
| **L1 — Connectivity tolerance** | Deliveries entered but unconfirmed survive network drops & crashes; idempotent retry on reconnect | MVP |
| **L2 — Full offline scoring** | Score entire overs/innings with zero connectivity; merge on sync; conflict resolution | Phase 2 |

## L1 — MVP behavior (SCORE-005, SCORE-012, SCORE-013)

- Every attempted delivery gets a client-generated idempotency key and
  lands in a persistent on-device queue (IndexedDB).
- Queue states: `pending` (unsent/unacked) → `confirmed` (server ack).
- On reconnect: retry pending in order (idempotent — server dedupes),
  then fetch authoritative state by version; reconcile UI.
- On app crash/restart mid-match: pending queue survives; reopening the
  match resumes at confirmed state + retries pending.
- The scorer always sees which deliveries are pending vs confirmed.

```mermaid
stateDiagram-v2
    entered --> pending : sent (no ack)
    pending --> confirmed : server ack + version
    pending --> pending : retry (same idempotency key)
    confirmed --> [*]
```

## L2 — Phase 2 design sketch (not built in MVP)

- Score N deliveries fully offline → on sync, server replays the client
  event log through the rules engine → accept-if-consistent else flag.
- Conflicts (two devices, or scorer reassigned mid-offline): server state
  is authoritative; offline batch is validated against it; divergent
  batches become an organizer-visible exception, not silent loss.
- Requires: per-delivery causal ordering, server-side merge semantics,
  offline state UI. Estimated the single hardest feature in the product —
  pulled forward only if a real venue proves L1 insufficient (PO flagged:
  check venue connectivity before first tournament).

## What L1 does NOT promise (say this honestly to users)

- A dead connection mid-delivery-entry still requires re-entry of that
  ball (queue starts at "sent").
- Two scorers cannot both score offline and merge later.
