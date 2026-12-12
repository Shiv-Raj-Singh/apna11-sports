-- Epic 4: fixtures & match lifecycle (FIXTURE-002/004/007, MATCH-001/008)
ALTER TABLE "matches" ADD COLUMN "toss_winner_id" TEXT;
ALTER TABLE "matches" ADD COLUMN "toss_decision" TEXT; -- bat | field
ALTER TABLE "matches" ADD COLUMN "team_a_source" TEXT; -- e.g. "seed:1" | "W:<matchId>" | "L:<matchId>"
ALTER TABLE "matches" ADD COLUMN "team_b_source" TEXT;
ALTER TABLE "matches" ADD COLUMN "published_at" TIMESTAMP(3); -- fixture Draft until published (FIXTURE-002)
ALTER TABLE "matches" ADD COLUMN "stage_label" TEXT; -- e.g. "Semi Final 1", "Final", "Round 3"
-- TBD bracket slots (FIXTURE-004/007): teams may be unresolved until progression
ALTER TABLE "matches" ALTER COLUMN "team_a_id" DROP NOT NULL;
ALTER TABLE "matches" ALTER COLUMN "team_b_id" DROP NOT NULL;
