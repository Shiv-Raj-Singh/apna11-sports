-- Assisted-OTP visibility (AUTH-001 assisted mode / OQ-OPS-02):
-- the organizer dashboard needs the plaintext phone + code to relay.
-- Populated ONLY when OTP_PROVIDER=assisted; nulled on burn.
ALTER TABLE "otp_challenges" ADD COLUMN "assist_phone" TEXT;
ALTER TABLE "otp_challenges" ADD COLUMN "assist_code" TEXT;
