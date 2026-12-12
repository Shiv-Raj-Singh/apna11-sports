---
spec: SPEC-META
title: Requirements Standard
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Requirements Standard

How every specification and requirement in `specs/` is structured, named
and tracked. This document is the contract the personas and the
traceability tooling rely on.

## Spec file frontmatter

Every spec file starts with YAML frontmatter:

```yaml
---
spec: SPEC-AUTH                 # stable spec id, SCREAMING-KEBAB
title: Authentication & Authorization
version: 0.1.0                  # semver of THIS spec document
status: Approved                # spec-level rollup status
owner: Shiv Raj Singh           # accountable person
last-reviewed: 2026-12-12
domains: [auth]                 # requirement prefixes contained here
---
```

Spec version rules: patch = editorial fix, minor = requirement added or
relaxed, major = behaviour change to an existing approved requirement.

## Requirement ID scheme

`<PREFIX>-<NNN>` — prefix from the registry below, number unique within
the prefix, never reused (deprecated IDs stay reserved).

| Prefix | Domain | Spec file |
|---|---|---|
| AUTH | Authentication, sessions, RBAC, scoped permissions | `specs/domains/auth.md` |
| PLAYER | Player profiles, registration, privacy | `specs/domains/players.md` |
| TEAM | Teams, squads, transfers, playing XI | `specs/domains/teams.md` |
| TOURNAMENT | Tournaments, seasons, grounds, announcements | `specs/domains/tournaments.md` |
| FIXTURE | Scheduling, formats, rescheduling, conflicts | `specs/domains/fixtures.md` |
| MATCH | Match lifecycle: toss, playing squad, interruptions, result | `specs/domains/live-scoring.md` |
| RULE | Cricket rules engine: configurable rules, local overrides | `specs/domains/cricket-rules.md` |
| SCORE | Delivery recording, innings, undo, persistence, recovery | `specs/domains/live-scoring.md` |
| PUBLIC | Public viewer experience, shared data surface | `specs/domains/public-experience.md` |
| STAT | Statistics, rankings, awards | `specs/domains/statistics.md` |
| POINTS | Points table, NRR, tie-breakers | `specs/domains/points-table.md` |
| AUCTION | Optional auction module | `specs/domains/auction.md` |
| NFR | Non-functional requirements | `specs/cross-cutting/non-functional.md` |
| SEC | Security & privacy requirements | `specs/cross-cutting/security-privacy.md` |
| UX | UI/UX requirements | `specs/cross-cutting/ui-ux.md` |
| RES | Resilience & self-healing | `specs/cross-cutting/resilience.md` |
| DEMO | Demo environment & seed data | `specs/operations/demo-environment.md` |
| LOG | Logging & observability | `specs/cross-cutting/observability.md` |
| FEE | Fees & pricing layer | `specs/domains/fees-pricing.md` |

New prefixes require an edit to this registry and the spec index.

## Requirement block format

```markdown
### PREFIX-NNN — Short title
- **Status:** Proposed
- **Priority:** P0 | P1 | P2
- **Class:** Confirmed | Proposed | Assumption | Open Question | Future Enhancement
- **Actors:** who performs/uses it
- **Depends on:** other IDs (optional)
- **Description:** what and why
- **Business rules:** numbered rules
- **Acceptance criteria:**
  - Given … When … Then …
- **Edge cases / errors:** notable ones
```

Fields beyond this compact form (preconditions, validation tables,
related tests) are added where the domain needs them — see
`templates/spec-new-feature.md` for the full template.

## Lifecycle (status)

`Draft → Pending Review → Approved → In Development → Implemented →
Tested → Released` (+ `Deprecated` from any state).

- Status is a rollup of **approval** (Draft/Pending Review/Approved) and
  **delivery** (In Development/Implemented/Tested/Released). A requirement
  is implementable only at `Approved`.
- `Deprecated` keeps the ID reserved forever.

## Classification (class)

Independent of status — what the PO has actually decided:

- **Confirmed** — PO stated this explicitly.
- **Proposed** — our recommendation, awaiting PO decision.
- **Assumption** — reasonable guess; must be confirmed before build.
- **Open Question** — needs PO input; options documented.
- **Future Enhancement** — agreed out of MVP scope.

## Consistency rules

- IDs are immutable; renumbering is forbidden.
- One requirement lives in exactly one file; cross-reference, don't copy.
- Acceptance criteria are the contract QA tests against — Arjun may not
  edit them without PO approval; Kavya tests the spec, not the code.
- `traceability/requirements.yaml` is generated from these files — keep
  the `### PREFIX-NNN — Title` heading format exactly so tooling can parse it.
