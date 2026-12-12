# Open Questions — Consolidated PO Decision List

> **2026-12-12 (D-014): PO approved the spec set — every proposed answer
> below is CONFIRMED unless noted.** Items remain listed here as the
> record of what was decided; truly-new questions append below.

Everything needing a Product Owner decision, consolidated. Each links to
its spec and carries our recommendation. Answering = reply + we update
the spec + log it in DECISION_LOG.md.

## Rules engine (highest priority — defaults affect scoring)

| ID | Question | Proposed answer |
|---|---|---|
| OQ-RULE-01 | RESOLVED (D-011 + D-013): all defaults confirmed, all configurable per tournament. Remaining: manual-extras entry mechanics (normal runs vs correction entry) | As table in RULE-002 |
| OQ-RULE-02 | Tied super over → what? Abandoned match → split points or replay? | Shared result / seeding; tournament-config |
| OQ-RULE-03 | Boundary-only scoring or also "all runs count" mode? | Support both (config flag) |
| OQ-RULE-04 | Cheap rain target (avg run-rate) or no-result only? | No-result only for MVP |
| OQ-RULE-05 | Penalty runs used locally? | Keep configurable, default off |

## Auth & accounts

| ID | Question | Proposed answer |
|---|---|---|
| OQ-AUTH-01 | Organizer vs Tournament Admin — merge or keep? | Keep both (operational vs full control) |
| OQ-AUTH-02 | Account deletion: hard delete vs anonymize PII keep stats? | Anonymize |

## Players & teams

| ID | Question | Proposed answer |
|---|---|---|
| OQ-PLAYER-01 | Show birth year publicly or nothing? | Nothing for MVP |
| OQ-PLAYER-02 | Player in multiple squads in one tournament? | No |
| OQ-TEAM-01 | Default squad size? | 15 |
| OQ-TEAM-02 | Transfers in MVP? | Organizer-only |
| OQ-TEAM-03 | Substitute/impact-player rules needed? | Not MVP |

## Fixtures & points

| ID | Question | Proposed answer |
|---|---|---|
| OQ-FIXTURE-01 | Min gap between a team's matches? | 3 h, tournament-config |
| OQ-FIXTURE-02 | Group-stage format in MVP? | Phase 2 |
| OQ-POINTS-01 | Knockout washout: replay or seed-advance? | Config; default seed-advance |
| OQ-POINTS-02 | Tie-break order? | Points → NRR → H2H → wins → config |
| OQ-POINTS-03 | Forfeit/walkover treatment? | Config; full-quota-overs convention |

## Scoring UX

| ID | Question | Proposed answer |
|---|---|---|
| OQ-SCORE-01 | Ever physically delete a delivery? | No — reversal-only |
| OQ-SCORE-02 | Full per-ball fields or quick-tap? | Quick-tap + detail on demand |

## Stats

| ID | Question | Proposed answer |
|---|---|---|
| OQ-STAT-01 | Leaderboard eligibility thresholds + cap tie-breaks? | ≥2 innings / ≥1 over; order in STAT-006/007 |
| OQ-STAT-02 | MVP/POTM formula? | Deferred with the feature |

## Ops

| ID | Question | Proposed answer |
|---|---|---|
| OQ-OPS-01 | Hosting platform? | Vercel Hobby + Render Free + Neon Free (verified ₹0 2026-12-12) — approve the proposal? |
| OQ-OPS-02 | No ₹0 SMS OTP exists — launch alternative? | Assisted OTP via organizer dashboard (AUTH-001) — approve, or accept a paid SMS budget? |
| OQ-OPS-03 | Player-photo storage on ₹0 stack (Render has no disk) | Cloudflare R2 free (10 GB) vs defer photos — pick |
| OQ-RES-01 | Reconciliation sweep cadence? | Hourly + on-demand trigger |
| OQ-RES-02 | Auto-restart policy / backoff ceiling? | Platform default; tune at deploy |
| OQ-API-01 | Validation lib: class-validator vs zod? | zod (shareable with web) |
| OQ-TOURNAMENT-01 | Entry-fee fields now? | Simple paid/unpaid flag |

## Fees & pricing

| ID | Question | Proposed answer |
|---|---|---|
| OQ-FEE-01 | Which actions are actually paid, final prices? | placeholders in FEE-002; decide before enabling collection |
| OQ-FEE-02 | Fee recipient — platform vs organizer share? | decide with first paid feature |
| OQ-FEE-03 | `feeStatus=pending` blocking or advisory? | advisory — never block scoring for a fee |
