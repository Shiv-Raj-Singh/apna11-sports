# Deploy runbook — Apna11 staging/production (free tier)

Topology per `specs/operations/deployment-strategy.md`:
**Vercel** (web) + **Render** (API + Socket.IO) + **Neon** (Postgres).
All ₹0, personal accounts, no payment methods attached.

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

   `NODE_ENV=production` and `OTP_PROVIDER=assisted` come from the
   blueprint. **`OTP_DEV_CODE` must not be set** — it is ignored in
   production, and its absence is the prod-OTP check.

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
  `123456` fails verify. Assisted OTP: organizer dashboard shows the
  pending code (OQ-OPS-02 flow).
- Approve a result → public points table updates immediately (no ISR
  staleness — no-store fetches, PRs #22/#24).

## Post-deploy housekeeping (spec-required)

- Update `specs/operations/disaster-recovery.md`: Neon PITR is thin
  (6h/1 snapshot) — schedule `pg_dump` to personal storage as real backup.
- Photo storage deferred (OQ-OPS-03) — Render filesystem is ephemeral.
- Watch free-tier meters: Render 5 GB/mo egress, Neon 100 CU-hrs + 1 GB,
  Vercel 100 GB/mo.
