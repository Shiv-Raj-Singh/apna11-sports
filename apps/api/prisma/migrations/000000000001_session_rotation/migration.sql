-- Session rotation + reuse detection (AUTH-002)
ALTER TABLE "sessions" ADD COLUMN "generation" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "sessions" ADD COLUMN "refresh_token_hash" TEXT NOT NULL DEFAULT '';
