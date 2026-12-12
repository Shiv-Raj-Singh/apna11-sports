---
article: KB-PRODUCT-BACKGROUND
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
related-specs: [SPEC-VISION, SPEC-PRD]
---

# Product Background

Apna11 Sports ("Apna Maidan, Apni Pehchaan") is a grassroots cricket
tournament platform for Indian villages and local communities.

## The first real use case

One organizer, one tournament, one village — tennis-ball cricket. The
data model carries tournament/village/season scoping so multi-village
growth never needs schema redesign, but the MVP UI optimizes for that
single-tournament flow.

## Audience reality

- Devices: entry-level Android, shared phones common.
- Network: unstable 3G/4G at grounds; assume drops mid-match.
- Users: low software literacy; organizers are volunteers; scorers are
  often players pressed into duty.
- Language: English first; Hindi planned.

## What makes or breaks the product

1. **Scoring correctness** — a wrong score or lost ball destroys trust.
2. **Zero-friction public viewing** — the audience is anyone with a link.
3. **Survival of the messiest real-world flow** — reassigned scorers,
   rained-out matches, disputed results.

## History

Project founded Dec 2026. Documentation-first: the SDD foundation
(specs, personas, traceability) precedes any code.
