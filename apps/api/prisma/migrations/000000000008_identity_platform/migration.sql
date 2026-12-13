-- Epic: identity platform (AUTH-018..023, FEE-007..009, ADMIN-*, ANLY-*, PLAYER-011)

ALTER TABLE "users" ADD COLUMN "email" TEXT;
ALTER TABLE "users" ADD COLUMN "email_verified_at" TIMESTAMPTZ;
ALTER TABLE "users" ADD COLUMN "phone_verified_at" TIMESTAMPTZ;
ALTER TABLE "users" ADD COLUMN "password_hash" TEXT;
ALTER TABLE "users" ADD COLUMN "must_change_password" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "users" ADD COLUMN "can_create_tournament" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "users" ADD COLUMN "avatar_data" BYTEA;
ALTER TABLE "users" ADD COLUMN "avatar_mime" TEXT;
ALTER TABLE "users" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'active';
CREATE UNIQUE INDEX "users_email_key" ON "users"("email") WHERE "email" IS NOT NULL;

ALTER TABLE "otp_challenges" ADD COLUMN "purpose" TEXT NOT NULL DEFAULT 'login';
ALTER TABLE "otp_challenges" ADD COLUMN "channel" TEXT NOT NULL DEFAULT 'assisted';
ALTER TABLE "otp_challenges" ADD COLUMN "email_hash" TEXT;
ALTER TABLE "otp_challenges" ADD COLUMN "provider_ref" TEXT;
ALTER TABLE "otp_challenges" ADD COLUMN "assist_email" TEXT;
CREATE INDEX "otp_challenges_email_hash_idx" ON "otp_challenges"("email_hash");

CREATE TABLE "payment_requests" (
  "id"            TEXT PRIMARY KEY,
  "user_id"       TEXT NOT NULL REFERENCES "users"("id"),
  "action"        TEXT NOT NULL,
  "amount_paise"  INTEGER NOT NULL,
  "method"        TEXT NOT NULL,
  "status"        TEXT NOT NULL DEFAULT 'pending',
  "ref_note"      TEXT,
  "reason"        TEXT,
  "decided_by_id" TEXT REFERENCES "users"("id"),
  "decided_at"    TIMESTAMPTZ,
  "created_at"    TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX "payment_requests_status_idx" ON "payment_requests"("status");
CREATE INDEX "payment_requests_user_idx" ON "payment_requests"("user_id");

CREATE TABLE "visitor_logs" (
  "id"         TEXT PRIMARY KEY,
  "ts"         TIMESTAMPTZ NOT NULL DEFAULT now(),
  "path"       TEXT NOT NULL,
  "ip"         TEXT,
  "ua"         TEXT,
  "referrer"   TEXT,
  "geo"        TEXT,
  "day_bucket" TEXT NOT NULL,
  "user_id"    TEXT
);
CREATE INDEX "visitor_logs_day_bucket_idx" ON "visitor_logs"("day_bucket");
CREATE INDEX "visitor_logs_ts_idx" ON "visitor_logs"("ts");
