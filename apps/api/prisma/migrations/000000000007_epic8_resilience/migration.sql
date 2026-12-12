-- Epic 8 hardening (RES-003/004): stamp when stats last materialized so a
-- failed recompute is detectable and repairable by the reconcile sweep.
ALTER TABLE "match_results" ADD COLUMN "stats_recomputed_at" TIMESTAMP(3);
