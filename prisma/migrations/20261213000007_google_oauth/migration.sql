-- Store verified Google OAuth subject identifier for passwordless/1-click Google Sign-In
ALTER TABLE "profiles"
  ADD COLUMN IF NOT EXISTS "google_sub" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "profiles_google_sub_key"
  ON "profiles"("google_sub");
