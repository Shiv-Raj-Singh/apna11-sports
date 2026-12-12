---
spec: SPEC-BRD
title: Business Requirements Document
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Business Requirements Document

## Business context

Village and community cricket tournaments in India are numerous, popular
and almost entirely unmanaged by software. Organizers are volunteers or
local committees; budgets are small or zero; connectivity is unreliable;
devices are entry-level Android phones.

## Stakeholders

| Stakeholder | Interest |
|---|---|
| Product Owner (Shiv Raj Singh) | Product direction, spec approval, release approval |
| Tournament organizers / committees | Run tournaments cheaply and credibly |
| Scorers (often a player or volunteer) | Score accurately under pressure, on one phone |
| Players | Recognition, records, fair selection |
| Public viewers | Follow their village/team/players live |
| Future: sponsors, local businesses | Audience reach (future module) |

## Business objectives

1. Prove end-to-end tournament value with real local tournaments (MVP).
2. Keep operating cost near zero at small scale — free-tier-friendly
   architecture, no paid services in MVP.
3. Build a durable player data asset: profiles and career stats that make
   the platform sticky across seasons.
4. Earn trust through correctness — scores and points tables must be
   right every time; a wrong table destroys credibility faster than
   missing features.

## Constraints

- Zero-to-minimal infrastructure spend until traction justifies cost.
- English UI first; content must not hard-block a Hindi launch.
- No paid SMS at MVP scale without a costed decision — OTP provider is
  pluggable and local dev uses a fixed test OTP.
- Personal data: collect the minimum; phone numbers and personal details
  are never public (see [security-privacy](../cross-cutting/security-privacy.md)).

## Risks

| Risk | Mitigation |
|---|---|
| Scorer loses connectivity mid-over | Pending/confirmed delivery model, idempotent retries, crash recovery |
| Disputed scoring corrections | Full audit trail; result approval step before stats/table commit |
| Organizer errors (wrong squad, wrong fixture) | Approval gates, edit windows, audit history |
| Low digital literacy | Persona-driven UX spec, minimal steps per task |
| Scope creep | Spec-driven workflow; `Future Enhancement` class exists to park ideas |

## Out of scope (business)

Monetization, fees, sponsorship workflows, formal dispute adjudication —
documented as future modules; revisit after MVP tournaments.
