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

### D-016 — 2026-12-13 — Registration-first auth with passwords

Decision: sign-in requires a pre-existing activated account.
Registration collects name, mobile, email, and a self-selected role
(viewer | player | organizer only — scorer/admin/etc. remain assigned
per AUTH-009). Sign-in accepts email+password or phone+password;
phone-OTP sign-in is retained as a second method. Forgot-password
resets via OTP to email or mobile (user's choice). Phone+email are
unique identifiers; phone is OTP-verified during registration.
Context: PO direction — auto-create-on-OTP meant anyone with a phone
could sign in without an account; real usage needs registered identity
+ payments gating.
Rationale: password login works at ₹0 everywhere; OTP retained for
phone-verified users and as reset channel.
Affects: AUTH-001 (revised), new AUTH-018/019/020; AUTH-005 superseded
by registration-collected details.

### D-017 — 2026-12-13 — OTP delivery: assisted default + flagged SMS

Decision: two OTP channels. `assisted` (organizer code-relay) is the
launch default and permanent fallback; `firebase` (Google Identity
Platform / Firebase phone auth) provides real SMS but ships
feature-flagged OFF. Enabling requires: PO approval, verified India
free-tier headroom including resends, and a spend guard that falls
back to assisted at the limit rather than billing. If a hard ₹0 cap is
not achievable, SMS stays off. Billing is never enabled without
explicit PO approval. UI must state how the code will arrive and offer
"get a code from your organizer" without re-entering the number.
Dev OTP remains ignored/rejected in production.
Context: real SMS in India otherwise needs DLT-registered templates;
Identity Platform OTP flows use Google's shared sender — but its India
free allowance is small and must be verified before trusting it.
Affects: AUTH-021, AUTH-023, AUTH-006, OQ-OPS-02 resolved.

### D-018 — 2026-12-13 — Payments: cash + UPI-QR now, PhonePe eval only

Decision: account activation payments collect via (1) cash → admin
approval, and (2) direct UPI QR + manual verification at ₹0. PhonePe
PG is integrated behind a flag for evaluation — live checkout only
after merchant confirmation, verified ₹2 UPI support, known fee/refund
terms, and PO approval. If fees make ₹0 impossible, UPI-QR + cash
carry launch permanently.
Context: PO wants real payments but ₹0 operating cost; manual-verify
UPI is the zero-fee path already common in villages.
Affects: FEE-003 (revised), FEE-007, FEE-008, OQ-FEE-04.

### D-019 — 2026-12-13 — Account pricing confirmed

Decision: viewer free (non-negotiable), player ₹2, organizer ₹5 where
₹5 = ₹2 base + ₹3 tournament-creation capability (FEE-009). Per-
tournament fees on organizers beyond the first are unresolved —
flagged for the first real multi-tournament organizer.
Affects: FEE-002 (resolved OQ-FEE-01), FEE-009.

### D-020 — 2026-12-13 — Platform admin console + visitor analytics

Decision: the PO's own account is seeded as superAdmin with the full
console: user CRUD/search by name/phone/email, suspend/remove, role
management, password reset-and-share (must-change flag), invites,
payment-approval queue, and visitor analytics (IP, UA, path, geo best-
effort, anonymous-vs-registered split). Visitor logging retains 90
days and never logs credentials.
Context: single-owner operations — PO is support desk, fraud review,
and growth measurement in one screen.
Affects: new spec domains/admin-console.md; ADMIN-001..007, ANLY-001/002;
AUTH-023.2 bootstrap path.

### D-021 — 2026-12-13 — Avatars: upload or role-based default

Decision: every account gets a profile picture — user upload
(compressed ~≤150KB, DB-stored because free tiers have no durable
filesystem) or a bundled generic cricket illustration keyed to player
category (batsman/bowler/allrounder/keeper/generic). Never real
cricketers' photos — licensing.
Affects: PLAYER-011.
