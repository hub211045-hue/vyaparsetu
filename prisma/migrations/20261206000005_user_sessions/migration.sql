-- Track live user login counts, timestamps, and database-backed sessions
ALTER TABLE "profiles"
  ADD COLUMN IF NOT EXISTS "last_login_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "login_count" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "user_sessions" (
    "id" TEXT NOT NULL,
    "profile_id" TEXT NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "device_label" TEXT NOT NULL DEFAULT 'Web Browser',
    "last_active_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_sessions_profile_id_fkey"
      FOREIGN KEY ("profile_id") REFERENCES "profiles"("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "user_sessions_profile_id_revoked_at_expires_at_idx"
  ON "user_sessions"("profile_id", "revoked_at", "expires_at");

CREATE INDEX IF NOT EXISTS "idx_user_sessions_active"
  ON "user_sessions"("profile_id", "expires_at")
  WHERE "revoked_at" IS NULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "user_sessions" FROM anon, authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vyapar_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "user_sessions" TO vyapar_app;
  END IF;
END
$$;

ALTER TABLE "user_sessions" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_sessions_tenant_policy ON "user_sessions";
CREATE POLICY user_sessions_tenant_policy ON "user_sessions"
  USING (
    (SELECT current_setting('app.current_role', true)) = 'ADMIN'
    OR "profile_id" = (SELECT current_setting('app.current_profile_id', true))
  )
  WITH CHECK (
    (SELECT current_setting('app.current_role', true)) = 'ADMIN'
    OR "profile_id" = (SELECT current_setting('app.current_profile_id', true))
  );
