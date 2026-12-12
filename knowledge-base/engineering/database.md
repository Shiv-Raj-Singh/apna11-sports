---
article: KB-ENG-DB
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
related-specs: [SPEC-DB, SPEC-SCORING]
---

# Database Conventions

- Prisma schema is the source of truth; migrations via `prisma migrate`,
  one logical change per migration, reviewed by Vikram.
- Naming per [database-design](../../specs/architecture/database-design.md);
  uuid PKs, `created_at`/`updated_at` everywhere.
- **Append-only tables** (`deliveries`, `match_events`, `audit_events`):
  application code must never UPDATE/DELETE rows; undo = reversal events.
- No FK cascade deletes on historical data — use status fields.
- Idempotency + uniqueness live in DB constraints, not just app checks.
- Transactions: any write touching >1 table or a counter/version.
- Migrations in deployed envs follow expand → migrate → contract so
  rollback never breaks on a schema step.
- Seed data lives in `apps/api/prisma/seed.ts` (future) — dev fixtures
  only, clearly fake, no real PII.
