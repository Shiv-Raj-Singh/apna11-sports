---
article: KB-ENG-PRINCIPLES
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
related-specs: [SPEC-NFR, SPEC-HLD]
---

# Engineering Principles + Common Mistakes

## Principles

1. Spec-driven: implement only `Approved` requirements; behaviour changes
   start in specs.
2. Simplest reliable thing: monolith over microservices, boring tech,
   no speculative abstraction.
3. Scoring data is sacred: durability, idempotency, auditability over
   convenience.
4. Domain purity: scoring engine has zero I/O — if it imports Prisma,
   HTTP or Socket.IO, it's wrong.
5. Fail visibly, retry idempotently: never swallow errors in the write path.
5b. Self-healing by design: components detect failure, recover
    automatically where safe, degrade gracefully otherwise, and always
    log the recovery — silent repair is prohibited (RES-*).
6. Small diffs, one concern per PR; comments explain "why" only when the
   code can't.
7. Public/private serialization is a security boundary, not a convenience.

## Common mistakes (learned patterns — extend as lessons land)

- Treating overs as decimals (3.2 overs = 20 balls).
- Broadcasting before DB commit → public sees phantom deliveries.
- Optimistic UI presenting pending deliveries as confirmed.
- Filtering fields out of public responses instead of whitelisting.
- Reusing requirement IDs after deprecation.
- "Temporarily" skipping authZ checks "just for the scorer route".
- Editing acceptance criteria during implementation instead of asking.
- Retry storms: retries without idempotency keys or jitter.
- Self-repair without a log event — healing without visibility is
  indistinguishable from corruption (RES-008).
- Treating `console.log` as observability — logs are structured,
  correlated by `traceId`, and free of secrets/PII (LOG-*).
