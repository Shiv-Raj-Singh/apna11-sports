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

## OTP delivery (AUTH-021)

Sign-in/registration codes are phone-keyed challenges; the delivery
channel is pluggable and every provider failure falls back to
**assisted** — the challenge row itself is the delivery, surfaced on the
manage console's pending-codes panel (`GET /auth/otp/pending`), which
also has a one-tap WhatsApp relay button (`wa.me` deep link). A dead or
unreachable provider can never stall or break a request: all sends are
capped at 10 s.

Resolution order for an OTP request:

1. Caller-supplied email (registration passes `deliverToEmail`) → tries
   the email sender first.
2. Email sender order: **`BREVO_API_KEY` → HTTPS api.brevo.com** (works
   where SMTP is blocked) → `SMTP_URL` → dev console (non-prod only).
3. `OTP_CHANNEL=firebase` + `FIREBASE_API_KEY` → real SMS via Google
   Identity Toolkit (requires Blaze + Phone sign-in enabled).
4. Otherwise → `assisted` relay.

Verification semantics: `verifyByPhone` returns the actual channel used;
`registerVerify` stamps `emailVerifiedAt` for email delivery,
`phoneVerifiedAt` otherwise. Phone verification is parked (TODO).

### Env vars (Render env, all `sync:false` in `render.yaml`)

| Var | Purpose |
|---|---|
| `OTP_CHANNEL` | `assisted` (default) \| `firebase` |
| `OTP_SMS_DAILY_CAP` | SMS spend guard |
| `BREVO_API_KEY` / `BREVO_SENDER` | Brevo transactional HTTPS API key + verified sender (`Name <a@b>` or bare) |
| `SMTP_URL` / `SMTP_FROM` | SMTP fallback — **useless on Render Free** (25/465/587 egress-blocked) |
| `FIREBASE_API_KEY` | parked for paid SMS flip |

## Deployment notes (Render Free + Neon + Vercel)

- **Render Free egress-blocks SMTP ports** (25/465/587) — use Brevo or
  any HTTPS-mail provider, never `SMTP_URL`.
- `render.yaml` build runs `prisma migrate deploy` against the **direct**
  Neon endpoint (buildCommand strips `-pooler`); the pooler's
  transaction-mode session pooling leaves zombie advisory locks that
  fail later builds (P1002). App runtime keeps the pooler URL.
- Vercel drops GitHub push webhooks intermittently — a Deploy Hook
  (project Settings → Git) retriggers builds manually.
- Free-tier cold start ≈ 50 s after idle; first login may spin.

Status: API + web in active development — epics land as PRs on `main`.
