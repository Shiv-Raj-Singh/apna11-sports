-- Epic 3 structure fields (TOURNAMENT-001/004/006, TEAM-001/002,
-- PLAYER-005, OQ-TOURNAMENT-01 fee flag)
ALTER TABLE "tournaments" ADD COLUMN "village" TEXT;
ALTER TABLE "tournaments" ADD COLUMN "description" TEXT;
ALTER TABLE "tournaments" ADD COLUMN "rules_text" TEXT;
ALTER TABLE "tournaments" ADD COLUMN "eligibility_text" TEXT;
ALTER TABLE "tournaments" ADD COLUMN "start_date" TIMESTAMP(3);
ALTER TABLE "tournaments" ADD COLUMN "end_date" TIMESTAMP(3);
ALTER TABLE "tournaments" ADD COLUMN "player_reg_open_at" TIMESTAMP(3);
ALTER TABLE "tournaments" ADD COLUMN "player_reg_close_at" TIMESTAMP(3);
ALTER TABLE "tournaments" ADD COLUMN "team_reg_open_at" TIMESTAMP(3);
ALTER TABLE "tournaments" ADD COLUMN "team_reg_close_at" TIMESTAMP(3);

ALTER TABLE "teams" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'pending'; -- pending|approved|rejected|withdrawn (TEAM-002)
ALTER TABLE "teams" ADD COLUMN "village" TEXT;
ALTER TABLE "teams" ADD COLUMN "fee_status" TEXT NOT NULL DEFAULT 'unpaid'; -- OQ-TOURNAMENT-01

ALTER TABLE "player_profiles" ADD COLUMN "bio" TEXT;
ALTER TABLE "squad_members" ADD COLUMN "jersey_name" TEXT;
ALTER TABLE "tournament_registrations" ADD COLUMN "availability" TEXT NOT NULL DEFAULT 'available'; -- PLAYER-005
ALTER TABLE "tournament_registrations" ADD COLUMN "availability_note" TEXT;
