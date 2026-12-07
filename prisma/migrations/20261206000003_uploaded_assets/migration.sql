-- CreateTable
CREATE TABLE "uploaded_assets" (
    "id" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "uploaded_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uploaded_assets_filename_key" ON "uploaded_assets"("filename");

-- Ensure RLS coverage across remaining tables and revoke Supabase Data API anon/authenticated roles when present
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
  END IF;
END
$$;

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_reset_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE uploaded_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profiles_app_select ON profiles;
CREATE POLICY profiles_app_select ON profiles FOR SELECT
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR id = current_setting('app.current_profile_id', true)
  );

DROP POLICY IF EXISTS businesses_app_select ON businesses;
CREATE POLICY businesses_app_select ON businesses FOR SELECT USING (true);

DROP POLICY IF EXISTS categories_app_select ON product_categories;
CREATE POLICY categories_app_select ON product_categories FOR SELECT USING (true);

DROP POLICY IF EXISTS reviews_app_select ON business_reviews;
CREATE POLICY reviews_app_select ON business_reviews FOR SELECT USING (true);

DROP POLICY IF EXISTS uploaded_assets_app_all ON uploaded_assets;
CREATE POLICY uploaded_assets_app_all ON uploaded_assets FOR ALL USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON uploaded_assets TO vyapar_app;
