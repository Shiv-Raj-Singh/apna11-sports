---
spec: SPEC-DEPLOY
title: Deployment Strategy & CI/CD Proposal
version: 0.2.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Deployment Strategy

**Nothing in this document is provisioned.** Provider selection is a
proposal pending PO approval (OQ-OPS-01). Vendor limits below were
verified against live pricing/docs pages on **2026-12-12** — re-verify
before launch; free tiers change.

## Hard constraint (D-010)

**First deployment must cost ₹0 recurring, on personal accounts only.**
No paid upgrades, no billable overages — services must suspend or
degrade, never charge.

## Proposed ₹0 topology

| Layer | Provider | Included URL | Role |
|---|---|---|---|
| Web (Next.js PWA) | Vercel Hobby | `*.vercel.app` | SSR/ISR public pages + app shell |
| API (NestJS + Socket.IO) | Render Free web service | `*.onrender.com` | REST + WebSocket gateway |
| PostgreSQL | Neon Free | `*.neon.tech` endpoint | Primary datastore |

Why this split: Vercel's CDN is ideal for the public surface but cannot
host a long-lived Socket.IO server; Render free runs a real Node process
with WS support; Neon is the strongest free Postgres (Neon's own free
Postgres on Render expires after 30 days — disqualified for permanent
player data).

## Verified limits & at-limit behaviour

### Vercel Hobby (web)

| Limit | Verified value | At limit |
|---|---|---|
| Cost | $0/mo | — |
| Fast Data Transfer | 100 GB/mo | Hobby has no paid overage — service pauses / must upgrade |
| Requests | 1M CDN req/mo | same |
| Function invocations | 1M/mo; 4h Fluid Active CPU | same |
| Custom domain | supported | optional |
| **ToS** | **personal/non-commercial use only** | commercial use requires Pro — flagged: Apna11 is personal today |

### Render Free (API)

| Limit | Verified value | At limit |
|---|---|---|
| Cost | $0/mo (512 MB RAM, <1 CPU) | — |
| Instance hours | 750 free hrs/mo per workspace | **all free services suspended until month reset** |
| Idle behaviour | spins down after 15 min no inbound traffic (incl. WS messages) | ~1 min spin-up + Render loading page on next request |
| Bandwidth | 5 GB/mo outbound (Hobby workspace) | **no payment method on file → suspend, no charge** |
| Filesystem | ephemeral | uploads lost on redeploy/spin-down → external storage needed |
| Restarts | may restart at any time | resync path (RES-001) covers |
| External-DB traffic | "uncommonly high" service-initiated traffic (incl. external DB) may trigger suspension | documented risk — keep chatter modest; only fix is paid plan |
| SSH/disks/scaling/jobs | not available on free | — |

### Neon Free (database)

| Limit | Verified value | At limit |
|---|---|---|
| Cost | $0, **no credit card required, no time limit** | — |
| Compute | 100 CU-hrs/mo per project, up to 2 CU | no card on file → compute suspends, no charge |
| Storage | 1 GB/project | writes blocked at cap |
| Egress | 5 GB/mo per project | no card → suspended, no charge |
| Scale-to-zero | after 5 min idle — **cannot be disabled on free** | first query pays cold-start latency (~hundreds of ms) |
| Branches | 10/project; 100 projects | — |
| Point-in-time restore | up to 6 h window / 1 GB changes, 1 snapshot | weak vs DR doc — see mitigation |

## ₹0-safety posture (how "no charges" is enforced)

- **No payment method attached to Render or Neon** → their only
  overage path is suspension, never billing. This is the control.
- Vercel Hobby cannot bill for overages at all (limits → pause/upgrade
  prompts).
- Any future paid trial requires explicit PO decision in DECISION_LOG.

## Known risks in the ₹0 stack (honest list)

1. **Cold starts:** both Render (15-min idle spin-down) and Neon (5-min
   scale-to-zero) sleep. Match-day checklist mitigates (see
   [match-day-readiness](match-day-readiness.md)).
2. **Bandwidth:** 5 GB/mo Render egress ≈ ~100k scorecard payloads —
   enough for MVP tournaments, watch the meter.
3. **External-DB suspension trigger:** Render documents external-DB
   traffic as a suspension cause — keep query volume modest; upgrade =
   the only fix if flagged.
4. **Neon PITR is thin** (6 h window, 1 snapshot) → scheduled
   `pg_dump` to personal storage (e.g. GitHub artifact / Drive) as the
   real backup until paid DR exists. Update DR doc at first deploy.
5. **Photo storage:** Render has no disk — player photos need free
   object storage (Cloudflare R2 free 10 GB / Cloudinary free) or defer
   PLAYER-002 to first paid phase. OQ-OPS-03.
6. **Vercel Hobby ToS = non-commercial** — fine now; revisit if the
   platform ever monetizes.

## Phone OTP — launch trade-off

No reliable ₹0 SMS OTP exists: MSG91/Twilio charge per SMS (+DLT
registration in India); WhatsApp auth templates bill per message;
Firebase Phone Auth requires a billing-enabled (Blaze) account — violates
the no-billing requirement even inside its free quota.

**Proposed launch alternative (for PO approval — OQ-OPS-02):**
**assisted OTP** — the OTP flow stays identical for the player, but the
code is delivered through the organizer instead of SMS:

- Player enters phone number → code generated → shown to the tournament
  organizer's device (dashboard) → organizer relays it (in person /
  their own WhatsApp) → player enters code → verified.
- Real OTP semantics preserved (expiry, attempts, single-use, hashed at
  rest) so swapping in a real SMS provider later is config, not rework.
- Works because MVP = one organizer running one tournament — every
  registering player knows the organizer anyway.
- Dev OTP stays fixed-code local-only; provider interface stays pluggable.

Fallback acceptance: slightly slower onboarding, requires organizer
proximity — acceptable at village-tournament scale, documented in
AUTH-001.

## Environments

| Env | Purpose | Cost |
|---|---|---|
| local | dev | Docker Compose — ₹0 |
| staging | free tier, same providers, separate Neon branch/project | ₹0 |
| production | free tier as above | ₹0 |

## CI/CD pipeline proposal (GitHub Actions — free for this repo)

Same gates as before: CI (lint/typecheck/tests/build/secret scan/
migration check) → Vikram review → merge → staging deploy → smoke →
**PO-approved** production deploy. GitHub Actions free minutes on a
private repo = 2,000/mo — enough at this cadence; public repo =
unlimited.

## Migration path to AWS (or any paid host) — future

Designed-in, not built:

- **Standard PostgreSQL** — Neon is plain Postgres; `pg_dump`/`pg_restore`
  or logical replication moves to RDS/EC2 with no dialect work.
- **Versioned Prisma migrations** — schema history replays on any target
  (`prisma migrate deploy`); no provider-specific DDL.
- **Environment-based config** — all provider specifics live in env vars
  (DATABASE_URL, OTP provider, storage endpoint); a provider swap is
  config + migration, not code.
- **Container-first API** — the NestJS app is a plain Node process;
  containerize → ECS/EC2/App Runner unchanged.
- **Socket.IO portability** — single-process now; Redis adapter at scale
  works identically on AWS.
- Cost reality on AWS (when needed): ~$20–35/mo minimal
  (EC2 + RDS t4g.micro) — earlier comparison retained as the target
  analysis when the time comes.
