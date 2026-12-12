# Specification Index — Apna11 Sports

Central index of all specifications. Requirement format and lifecycle:
[meta/requirements-standard.md](meta/requirements-standard.md).
Machine-readable registry: `traceability/requirements.yaml`.

## Meta

| Doc | Purpose |
|---|---|
| [Requirements standard](meta/requirements-standard.md) | ID scheme, format, lifecycle, classification |

## Product

| Doc | Purpose | Status |
|---|---|---|
| [Vision](product/vision.md) | Product vision, tagline, principles | Proposed |
| [PRD](product/prd.md) | Product requirements: goals, scope, module summary | Proposed |
| [BRD](product/brd.md) | Business context, stakeholders, success measures | Proposed |
| [MVP scope](product/mvp-scope.md) | What is in/out of the MVP and why | Proposed |
| [Roadmap](product/roadmap.md) | MVP → Phase 2 → future | Proposed |
| [User personas](product/personas.md) | Organizer, scorer, player, viewer profiles | Proposed |
| [User journeys](product/user-journeys.md) | Key end-to-end flows | Proposed |
| [Backlog](product/backlog.md) | Prioritized implementation backlog | Proposed |

## Domain specifications (functional requirements)

| Doc | Prefix | Coverage | Status |
|---|---|---|---|
| [Authentication & authorization](domains/auth.md) | AUTH | OTP login, sessions, RBAC, scoped roles | Proposed |
| [Players](domains/players.md) | PLAYER | Profiles, registration, approval, privacy | Proposed |
| [Teams](domains/teams.md) | TEAM | Creation, squads, transfers, playing XI | Proposed |
| [Tournaments](domains/tournaments.md) | TOURNAMENT | Seasons, venues, organizers, announcements | Proposed |
| [Fixtures & scheduling](domains/fixtures.md) | FIXTURE | Formats, generation, rescheduling, conflicts | Proposed |
| [Cricket rules engine](domains/cricket-rules.md) | RULE | Configurable rules, tennis-ball profile, local rules | Proposed |
| [Live scoring & match lifecycle](domains/live-scoring.md) | SCORE, MATCH | Ball-by-ball, persistence, undo, recovery, result | Proposed |
| [Public experience](domains/public-experience.md) | PUBLIC | Unauthenticated viewing surface | Proposed |
| [Statistics](domains/statistics.md) | STAT | Batting/bowling/fielding, awards, rankings | Proposed |
| [Points table](domains/points-table.md) | POINTS | Points, NRR, tie-breakers, worked examples | Proposed |
| [Auction](domains/auction.md) | AUCTION | Optional module | Future Enhancement |
| [Fees & pricing](domains/fees-pricing.md) | FEE | Configurable fee catalog, gateway-ready records | Proposed |
| [Future modules](domains/future-modules.md) | — | Payments, notifications, multi-sport, etc. | Future Enhancement |

## Cross-cutting

| Doc | Prefix | Coverage | Status |
|---|---|---|---|
| [Non-functional requirements](cross-cutting/non-functional.md) | NFR | Performance, availability, scale targets, i18n | Proposed |
| [Security & privacy](cross-cutting/security-privacy.md) | SEC | AuthZ enforcement, PII, rate limits, audit | Proposed |
| [UI/UX](cross-cutting/ui-ux.md) | UX | Scoring screen, public views, a11y, forms, low-bandwidth | Proposed |
| [Resilience & self-healing](cross-cutting/resilience.md) | RES | Auto-recovery, graceful degradation, repair sweeps | Proposed |
| [Real-time communication](cross-cutting/realtime.md) | — | Socket.IO design, channels, fan-out | Proposed |
| [Offline & sync](cross-cutting/offline-sync.md) | — | MVP tolerance vs Phase-2 full offline | Proposed |
| [Error handling](cross-cutting/error-handling.md) | — | Error format, codes, client behaviour | Proposed |
| [Observability](cross-cutting/observability.md) | LOG | Structured logging, correlation, metrics, alerting | Proposed |
| [API design](api/api-design.md) | — | REST conventions + initial contract surface | Proposed |

## Architecture & design

| Doc | Purpose | Status |
|---|---|---|
| [High-level design](architecture/hld.md) | System context, modules, data flow | Proposed |
| [Low-level design](architecture/lld.md) | Module internals, scoring engine design | Proposed |
| [Database design](architecture/database-design.md) | Schema, ERD, migrations approach | Proposed |

## Testing & operations

| Doc | Purpose | Status |
|---|---|---|
| [Test strategy](testing/test-strategy.md) | Test pyramid, quality gates, coverage targets | Proposed |
| [Deployment strategy](operations/deployment-strategy.md) | ₹0 verified stack (Vercel/Render/Neon), CI/CD proposal, AWS migration path | Proposed |
| [Match-day readiness](operations/match-day-readiness.md) | Cold-start warm-up, socket/score recovery checklist | Proposed |
| [Disaster recovery](operations/disaster-recovery.md) | Backup/restore, RPO/RTO targets | Proposed |

## Supporting

- Decisions & open questions: `decisions/`
- Traceability: `traceability/`
- Workflow design: `workflows/`
- Document templates: `templates/`
