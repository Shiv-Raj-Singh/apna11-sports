-- Epic 5: scoring write-path (SCORE-001..013)
-- Expand-migrate only: every new column is nullable or carries a default.

-- deliveries: replay ordering, scorer attribution, flags the engine needs
ALTER TABLE "deliveries" ADD COLUMN "seq" INTEGER;
ALTER TABLE "deliveries" ADD COLUMN "free_hit" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "deliveries" ADD COLUMN "crossed_on_wicket" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "deliveries" ADD COLUMN "note" TEXT;
ALTER TABLE "deliveries" ADD COLUMN "recorded_by" TEXT;

-- backfill seq per match in insertion order, then enforce
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY match_id ORDER BY created_at, id) AS rn
  FROM "deliveries"
)
UPDATE "deliveries" d SET "seq" = r.rn FROM ranked r WHERE d.id = r.id;

ALTER TABLE "deliveries" ALTER COLUMN "seq" SET NOT NULL;
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_match_id_seq_key" UNIQUE ("match_id", "seq");
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_recorded_by_fkey"
  FOREIGN KEY ("recorded_by") REFERENCES "users" ("id") ON DELETE SET NULL;

-- rules_profiles: remaining engine fields (RULE-011, RULE-008, boundary config)
ALTER TABLE "rules_profiles" ADD COLUMN "free_hit_dismissals" JSONB NOT NULL DEFAULT '["runOut","stumped"]';
ALTER TABLE "rules_profiles" ADD COLUMN "boundary_four" INTEGER NOT NULL DEFAULT 4;
ALTER TABLE "rules_profiles" ADD COLUMN "boundary_six" INTEGER NOT NULL DEFAULT 6;
ALTER TABLE "rules_profiles" ADD COLUMN "all_run_only" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "rules_profiles" ADD COLUMN "cross_on_wicket" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "rules_profiles" ADD COLUMN "no_consecutive_overs" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "rules_profiles" ADD COLUMN "min_overs_for_result" INTEGER DEFAULT 5;
ALTER TABLE "rules_profiles" ADD COLUMN "super_over_enabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "rules_profiles" ADD COLUMN "super_over_overs" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "rules_profiles" ADD COLUMN "super_over_wickets" INTEGER NOT NULL DEFAULT 2;
