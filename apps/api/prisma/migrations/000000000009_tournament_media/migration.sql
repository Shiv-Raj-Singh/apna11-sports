-- TOURNAMENT-012: tournament media — image bytes (bytea, capped client-side)
-- and external video links; one featured image drives the public hero.
CREATE TABLE "tournament_media" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "tournament_id" TEXT NOT NULL,
  "match_id" TEXT,
  "kind" TEXT NOT NULL DEFAULT 'image',
  "data" BYTEA,
  "mime" TEXT,
  "url" TEXT,
  "caption" TEXT,
  "featured" BOOLEAN NOT NULL DEFAULT false,
  "uploaded_by" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "tournament_media_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tournament_media_tournament_fk" FOREIGN KEY ("tournament_id")
    REFERENCES "tournaments"("id"),
  CONSTRAINT "tournament_media_uploader_fk" FOREIGN KEY ("uploaded_by")
    REFERENCES "users"("id") ON DELETE SET NULL,
  CONSTRAINT "tournament_media_match_fk" FOREIGN KEY ("match_id")
    REFERENCES "matches"("id") ON DELETE SET NULL
);
CREATE INDEX "tournament_media_match_idx" ON "tournament_media" ("match_id");
CREATE INDEX "tournament_media_tournament_idx" ON "tournament_media" ("tournament_id");
