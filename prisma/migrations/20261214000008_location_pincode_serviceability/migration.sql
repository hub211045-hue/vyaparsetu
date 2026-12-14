-- Add structured geolocation, area locality, and delivery zone coverage to businesses
ALTER TABLE "businesses"
  ADD COLUMN IF NOT EXISTS "locality" TEXT,
  ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "delivery_radius_km" INTEGER,
  ADD COLUMN IF NOT EXISTS "serviceable_pincodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE INDEX IF NOT EXISTS "businesses_pincode_idx"
  ON "businesses"("pincode");

CREATE INDEX IF NOT EXISTS "businesses_serviceable_pincodes_gin_idx"
  ON "businesses" USING GIN ("serviceable_pincodes");
