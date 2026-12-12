# Product Owner Decision Log

Append-only record of PO decisions. Every spec approval, scope change and
rule confirmation lands here with rationale. Format:

```
### D-NNN — <date> — <title>
Decision: what was decided.
Context: why it came up.
Rationale: why this option.
Affects: requirement IDs / specs / ADRs touched.
```

---

### D-001 — 2026-12-12 — Operating model

Decision: Solo-maintainer; PO is final approver. Personas run in
sequential Devin sessions, manually triggered. Handoffs record
requirement IDs + spec commit + implementation PR commit. PR changes
after QA → rerun affected tests on the new commit.
Affects: workflows/persona-handoff.md, all skills.

### D-002 — 2026-12-12 — Approval mechanism

Decision: spec frontmatter `status: Approved` + commit = approval;
rationale recorded here. Phase-1 specs stay Proposed/Open Question.
Affects: requirements-standard.md, all specs.

### D-003 — 2026-12-12 — MVP scope

Decision: approved MVP list in `specs/product/mvp-scope.md`; auction
optional; payments/notifications/native/multi-sport deferred.
Affects: PRD §3, backlog.

### D-004 — 2026-12-12 — Single tournament focus, multi-tenant model

Decision: first UX = one organizer/tournament/village; schema keeps
series/village/season scoping.
Affects: TOURNAMENT-*, AUTH scoping.

### D-005 — 2026-12-12 — One active scorer with reassignment

Decision: exactly one authorized scorer per match; organizer may reassign
with audited handoff; concurrent scoring = future.
Affects: AUTH-014, SCORE-004, MATCH-005.

### D-006 — 2026-12-12 — Offline scope split (L1 now, L2 Phase 2)

Decision: MVP = crash recovery + pending/confirmed visibility + idempotent
retries; full offline sync deferred. PO to flag venue connectivity risk
before first tournament.
Affects: SCORE-005/012/013, offline-sync.md.

### D-007 — 2026-12-12 — Tech stack baseline

Decision: approved stack per ADR-0001..0005 (pnpm/Turborepo monorepo,
NestJS modular monolith, Next.js PWA, Postgres+Prisma, Socket.IO
single-process). AWS hosting options compared; choice deferred.
Fixed OTP dev-only; Redis deferred.
Affects: ADR-0001..0005, deployment-strategy.

### D-008 — 2026-12-12 — Tennis-ball default profile

Decision: tennis-ball cricket is the default rules profile; concrete
values (overs, LBW, no-ball, free hit) remain Open Questions until PO
confirms actual tournament rules; DLS out of MVP; rain → split points
or replay (proposed options).
Affects: RULE-002, RULE-009, POINTS-003, open-questions.md.

### D-009 — 2026-12-12 — Player onboarding & language

Decision: player self-registration via OTP + organizer approval; English
UI with i18n-ready architecture; Hindi Phase 2.
Affects: AUTH-001, PLAYER-003/004, NFR-008.

### D-010 — 2026-12-12 — ₹0 first deployment constraint

Decision: the first deployed environment must run at ₹0 recurring cost on
personal accounts only. No payment methods attached to any provider; all
free-tier limits must degrade/suspend, never bill.
Context: hosting evaluation for MVP launch.
Rationale: pre-revenue personal project; cost safety beats headroom.
Status: requirement confirmed (NFR-012). Provider selection
(Vercel Hobby + Render Free + Neon Free) and assisted-OTP sign-in remain
PROPOSALS pending verification/approval — OQ-OPS-01, OQ-OPS-02.
Affects: NFR-012, AUTH-001, AUTH-006, deployment-strategy,
match-day-readiness, OQ-OPS-01/02/03.

### D-011 — 2026-12-12 — Tennis-ball rules defaults (PO verbal, encoded)

Decision (PO message, encoded verbatim-intent):
- Format: tennis ball — confirmed.
- Overs per innings: configurable per tournament — confirmed.
- LBW: disabled — confirmed.
- No-ball: enabled, 1 run + extra ball + free hit — confirmed.
- Free hit: enabled — confirmed.
- Byes / leg-byes / penalty runs: NOT automated in the engine — handled
  manually by umpire/scorer — confirmed (interpretation of "no ni runs
  that can be handled by umpires and scorers"; PO to confirm entry
  mechanics: normal-runs vs manual-correction entry).
Still proposed (unanswered): balls/over=6, players=11, max bowler overs,
wide=1+rebowl, powerplay=none, tie/washout policy (OQ-RULE-02),
typical overs default for tournament setup.
Affects: RULE-002, RULE-004, OQ-RULE-01.

### D-012 — 2026-12-12 — Pricing layer now, gateway later

Decision (PO): include a configurable fee/pricing layer in the data model
with deliberately cheap placeholder prices (₹1/₹2/₹3) so a future payment
gateway is a provider swap, not a rebuild. Collection stays OFF in MVP;
feeStatus is manual (notApplicable/waived/paid). Public viewing is
permanently free.
Affects: FEE-001..006, future-modules payments row, OQ-FEE-01/02/03.

### D-013 — 2026-12-12 — Remaining rules defaults confirmed, all configurable

Decision (PO): accept the proposed defaults — overs=10, balls/over=6,
players=11, bowler cap=ceil(total/5), no powerplay, wide=1+rebowl — with
the constraint that EVERY parameter is configurable per tournament/
organizer. Default is a starting point, never a lock.
Affects: RULE-002 (all rows now Confirmed/configurable); OQ-RULE-01
resolved except manual-extras entry mechanics.

### D-014 — 2026-12-12 — PO approves the specification set

Decision: all specifications and requirements approved. Every `Proposed`
default and open-question proposal stands as confirmed:
- ₹0 stack (OQ-OPS-01): Vercel Hobby + Render Free + Neon Free
- Assisted OTP via organizer (OQ-OPS-02)
- Photo storage: Cloudflare R2 free (OQ-OPS-03)
- Fees: placeholder catalog (OQ-FEE-01); fee recipient + blocking
  semantics decided when collection enables (OQ-FEE-02/03 stay parked)
- Manual extras entry: dedicated manual-correction entry with audit
  note (keeps extras honest on the scorecard; OQ-RULE-01 final item)
- All remaining OQs (AUTH/PLAYER/TEAM/FIXTURE/POINTS/SCORE/STAT/RES/API/
  TOURNAMENT): proposed answers confirmed
- Tie/washout policy (OQ-RULE-02, OQ-POINTS-01): tournament-configurable,
  default seeding-advance for knockout washouts
Future Enhancement items (auction, last-man, gateway, rankings) remain
class FE — approved designs, not MVP scope.
Affects: every requirement (155 Approved, 10 parked FE); all spec
frontmatter → Approved.

### D-015 — 2026-12-12 — Demo environment & seed data requirements

Decision: the app must be locally demonstrable before any deployment.
A seeded demo tournament (≥4 teams × 11 players, realistic village
names, stats, one live match with running scorecard, believable
results) ships as first-class requirements DEMO-001..006. Production
seeding opt-in via env flag. Pre-deployment = PO runs both servers
locally and clicks through the demo.
Affects: new spec `specs/operations/demo-environment.md`; DEMO prefix.
