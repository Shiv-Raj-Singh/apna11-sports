# Apna11 Sports

Apna Maidan, Apni Pehchaan — a grassroots cricket tournament management
platform for villages and local communities in India.

Specification-driven: product behaviour is defined by approved specs in
`specs/`; engineering happens through three AI personas
(`.agents/skills/`): Arjun (developer), Kavya (QA), Vikram (review/DevOps).

Start here:

- `PRODUCT_OWNER_GUIDE.md` — operate the workflow without context loss
- `specs/INDEX.md` — specification index
- `knowledge-base/INDEX.md` — conventions & context
- `decisions/` — PO decisions, open questions, ADRs
- `workflows/` — spec-sync + persona handoff design
- `traceability/` — requirement registry & RTM framework
- `templates/` — reusable document templates

## Run the demo locally (DEMO-005)

```bash
pnpm install
pnpm db:up            # local Postgres
pnpm db:migrate       # apply migrations
pnpm db:seed:demo     # one full demo tournament — idempotent, demo-* ids
pnpm dev              # api :4000 · web :3000
```

Pre-deployment checklist — no login needed for any of it:

1. Open `http://localhost:3000` — the tournament listing shows
   **Rampur Premier League** (live).
2. Live match → public scorecard renders: Rampur Royals chasing
   Bithoor Blasters' total mid-innings, ball-by-ball log intact.
3. Completed fixtures show approved results ("won by N runs/wickets").
4. Player profiles are browsable (`/api/v1/players/demo-p-rampur-01`),
   teams list squads of exactly 11.
5. Knockout bracket shows Semi Finals + Final with TBD slots.

To try scoring: log in as the demo scorer `+919900000098`
(OTP `123456` in dev) — `demo-m3` is live and continues from the
seeded ball-by-ball log. To reset, re-run `pnpm db:seed:demo`.

Production seeding is opt-in only: the seed refuses when
`NODE_ENV=production` unless `ALLOW_DEMO_SEED=1` (DEMO-006).

Status: API + web in active development — epics land as PRs on `main`.
