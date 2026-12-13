-- Add TOTP (Google Authenticator) MFA columns on profiles and real Email/SMS OTP verification records
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OtpChannel') THEN
    CREATE TYPE "OtpChannel" AS ENUM ('EMAIL', 'SMS');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OtpPurpose') THEN
    CREATE TYPE "OtpPurpose" AS ENUM ('LOGIN_2FA', 'EMAIL_VERIFY', 'PHONE_VERIFY', 'PASSWORD_RESET');
  END IF;
END
$$;

ALTER TABLE "profiles"
  ADD COLUMN IF NOT EXISTS "email_verified_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "phone_verified_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "totp_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "totp_secret_enc" TEXT,
  ADD COLUMN IF NOT EXISTS "totp_temp_secret_enc" TEXT,
  ADD COLUMN IF NOT EXISTS "totp_backup_hashes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "totp_enabled_at" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "otp_verifications" (
    "id" TEXT NOT NULL,
    "profile_id" TEXT NOT NULL,
    "channel" "OtpChannel" NOT NULL,
    "purpose" "OtpPurpose" NOT NULL,
    "destination" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_verifications_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "otp_verifications_profile_id_fkey"
      FOREIGN KEY ("profile_id") REFERENCES "profiles"("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "otp_verifications_profile_id_channel_purpose_created_at_idx"
  ON "otp_verifications"("profile_id", "channel", "purpose", "created_at");

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "otp_verifications" FROM anon, authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vyapar_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "otp_verifications" TO vyapar_app;
  END IF;
END
$$;

ALTER TABLE "otp_verifications" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS otp_verifications_tenant_policy ON "otp_verifications";
CREATE POLICY otp_verifications_tenant_policy ON "otp_verifications"
  USING (
    (SELECT current_setting('app.current_role', true)) = 'ADMIN'
    OR "profile_id" = (SELECT current_setting('app.current_profile_id', true))
  )
  WITH CHECK (
    (SELECT current_setting('app.current_role', true)) = 'ADMIN'
    OR "profile_id" = (SELECT current_setting('app.current_profile_id', true))
  );
