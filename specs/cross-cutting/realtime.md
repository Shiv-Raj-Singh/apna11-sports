---
spec: SPEC-REALTIME
title: Real-Time Communication
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Real-Time Communication

## Decision (ADR-0005)

Single-process Socket.IO on the API server. MVP scale (hundreds of
viewers/match) doesn't justify Redis pub/sub; the adapter path is
documented for later.

## Channel model

| Channel | Audience | Payload |
|---|---|---|
| `match:{id}:update` | public viewers + scorer | Derived public scorecard + last delivery; version |
| `match:{id}:scorer` | active scorer | Confirmation of own write, authoritative state |
| `tournament:{id}` | public | Table/announcement changes |

- Namespaces: `/public` (unauthenticated) and `/scorer` (JWT-authed,
  server checks active-scorer scope per match).
- Public payloads come only from the whitelist serializer (SEC-002).

## Delivery semantics

- Server emits **after** DB commit — never broadcast uncommitted data.
- Events carry `match.version`; clients with gaps re-fetch REST snapshot
  (resync, not patch-chasing).
- Idempotent consumption: viewer UI renders latest version only.

## Fallback & resilience

- Socket.IO transport order: websocket → long-polling.
- If socket drops, client polls REST every 15 s as fallback; visible
  "reconnecting" state, never stale-data silent failure.
- Scorer reconnect → version check → resync (SCORE-012).

## Scaling path (documented, not built)

`@socket.io/redis-adapter` for multi-process; sticky sessions required
until then. Fan-out cost at MVP scale is trivial.
