# ADR-0005 — Socket.IO single-process for live scores

- **Status:** Proposed (D-007) | **Date:** 2026-12-12

## Context

Live ball-by-ball needs push to viewers; scorer needs write acks. Scale:
hundreds per match. Fallback transport matters on village networks.

## Decision

Socket.IO on the API process (websocket → long-polling fallback;
version-carrying events; REST resync). Redis adapter documented as the
scale-out path — not built now.

## Alternatives considered

- SSE: no easy client→server for scorer acks; weaker fallback story.
- Polling only: simplest, but live feel is a core product promise.
- Managed realtime (Pusher/Ably): paid; rejected for MVP.

## Consequences

Zero added infra; requires sticky sessions and post-commit emission
discipline. Scale limit known and documented.
