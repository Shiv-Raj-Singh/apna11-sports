# Deploy runbook — Apna11 staging/production (free tier)

Topology per `specs/operations/deployment-strategy.md`:
**Vercel** (web) + **Render** (API + Socket.IO) + **Neon** (Postgres).
All ₹0, personal accounts, no payment methods attached.

## Current staging deployment (live)

| Piece | Value |
|---|---|
| Web | `https://apna11-sports.vercel.app` (Vercel project `apna11-sports`, root `apps/web`) |
| API | `https://apna11-api.onrender.com` (Render service `apna11-api`, Singapore) |
| DB | Neon project `apna11`, branch `production`, Singapore (`ap-southeast-1`), pooled `DATABASE_URL` |
| Seed | demo seed applied — `demo-tournament` "Rampur Premier League", organizer `+919900000099`, scorer `+919900000098` |

Verified on this deployment (2026-12-13): health 200; public pages +
announcements + live score render signed-out; Socket.IO `/public` connects;
OTP request returns no `devCode`; `123456` → `OTP_INVALID`; assisted sign-in
verified end-to-end in the browser (organizer session, credentialed fetch).

## 1. Neon (Postgres)

1. neon.tech → sign up with GitHub → New Project (`apna11`, region closest to Render's).
2. Copy the pooled `DATABASE_URL` (keep `sslmode=require`).
3. Run migrations from repo root:

   ```bash
   DATABASE_URL="<neon-url>" pnpm --filter @apna11/api exec prisma migrate deploy
   ```

4. Seed demo data (staging only):

   ```bash
   DATABASE_URL="<neon-url>" ALLOW_DEMO_SEED=true pnpm --filter @apna11/api db:seed:demo
   ```

## 2. Render (API)

1. render.com → sign up with GitHub → New → Blueprint → this repo
   (reads `infrastructure/render.yaml`).
2. Set the `sync:false` env vars on the `apna11-api` service:

   | Key | Value |
   |---|---|
   | `DATABASE_URL` | Neon pooled URL from step 1 |
   | `JWT_SECRET` | `openssl rand -hex 32` |
   | `OTP_PEPPER` | `openssl rand -hex 32` |
   | `SESSION_PEPPER` | `openssl rand -hex 32` |
   | `WEB_ORIGIN` | `https://<app>.vercel.app` (set after step 3, then redeploy) |

   `NODE_ENV=production`, `OTP_PROVIDER=assisted` and `COOKIE_SAMESITE=none`
   come from the blueprint. **`OTP_DEV_CODE` must not be set** — it is
   ignored in production, and its absence is the prod-OTP check.
   `COOKIE_SAMESITE=none` is required because vercel.app → onrender.com is
   cross-site; without it `SameSite=Lax` session cookies never ride XHR
   and sign-in 401s immediately (fixed in `af35230`).

   Gotcha seen live: a `sync:false` value entered in the Blueprint review
   form may silently not save — `DATABASE_URL` was missing after apply and
   the build failed at `prisma migrate deploy` with "Environment variable
   not found". Always check the service's Environment tab after the
   blueprint applies; re-add missing vars there (Edit → Add variable →
   Save, rebuild, and deploy).

3. First build runs `prisma migrate deploy` automatically (also in the
   build command — repeat-safe).
4. Smoke: `curl https://<api>.onrender.com/api/v1/health` → `{"status":"ok"}`
   and `/api/v1/ready` → `{"status":"ok","checks":{"db":"ok"}}`.
   Note: free tier spins down after 15 min idle — first request can take
   ~1 min (Render loading page).

## 3. Vercel (web)

1. vercel.com → sign up with GitHub → Add New → Project → import repo.
2. Root Directory: `apps/web`. Framework: Next.js (auto).
3. Env var: `NEXT_PUBLIC_API_URL=https://<api>.onrender.com/api/v1`.
4. Deploy → note the `*.vercel.app` URL.
5. Back in Render set `WEB_ORIGIN` to that URL and redeploy (CORS).

## 4. Smoke checklist (signed-out)

- `https://<app>.vercel.app` loads; tournament list renders.
- A live match page updates the score without reload (socket through
  Render — free tier supports WS).
- Sign-in: `POST /auth/otp/request` does **not** return `devCode`, and
  `123456` fails verify. Assisted OTP: the code lands in
  `otp_challenges.assist_code` — the first sign-in (before anyone can
  reach `GET /auth/otp/pending`, which needs a session) is read from
  Neon directly; once an organizer is in, `GET /auth/otp/pending`
  lists phone + code for relay. No UI surfaces it yet — launch gap.
- Approve a result → public points table updates immediately (no ISR
  staleness — no-store fetches, PRs #22/#24).

## Post-deploy housekeeping (spec-required)

- Update `specs/operations/disaster-recovery.md`: Neon PITR is thin
  (6h/1 snapshot) — schedule `pg_dump` to personal storage as real backup.
- Photo storage deferred (OQ-OPS-03) — Render filesystem is ephemeral.
- Watch free-tier meters: Render 5 GB/mo egress, Neon 100 CU-hrs + 1 GB,
  Vercel 100 GB/mo.

## First-organizer bootstrap (AUTH-023.2)

No self-serve path creates the first organizer — by design, the platform
admin seeds it. At deploy time:

1. Set `ADMIN_PHONE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (and `ADMIN_NAME`)
   on the Render service, then run `pnpm --filter @apna11/api seed`
   once — creates/updates the PO superAdmin account (mustChangePassword
   on — rotate at first sign-in).
2. PO signs in at `/login` -> `/admin` -> **Add user** (role: organizer)
   with a temp password, or approves a self-registered organizer's ₹5
   payment from the **Approvals** tab.
3. The organizer's pending-codes panel (`/t/<id>/manage`) then relays
   every assisted OTP — players never need SMS.

Demo users (demo-organizer +919900000099, demo-scorer +919900000098,
demo players +9199001tNN1) ship with password `Demo@12345` for staging
smoke — disable/reset before real users join.
