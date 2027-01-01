-- VyaparSetu Enterprise Wholesale Pro Suite Migration
-- Adds GST/HSN/Slabs/Schemes/Barcodes, Batch & Expiry (FEFO), Delivery OTP + POD,
-- Khata Credit Limits/Net Terms/UPI Settlements, Returns & Credit Notes,
-- Order Templates, and Field Sales Rep (`SALES_REP`) portal support.

ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SALES_REP';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SettlementStatus') THEN
    CREATE TYPE "SettlementStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ReturnReason') THEN
    CREATE TYPE "ReturnReason" AS ENUM ('DAMAGED', 'EXPIRED', 'WRONG_ITEM', 'SHORT_DELIVERY');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ReturnStatus') THEN
    CREATE TYPE "ReturnStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CREDITED');
  END IF;
END
$$;

ALTER TABLE "businesses"
  ADD COLUMN IF NOT EXISTS "upi_id" TEXT,
  ADD COLUMN IF NOT EXISTS "upi_display_name" TEXT;

ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "hsn_code" TEXT,
  ADD COLUMN IF NOT EXISTS "gst_rate" DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "barcode" TEXT,
  ADD COLUMN IF NOT EXISTS "wholesale_slabs" JSONB,
  ADD COLUMN IF NOT EXISTS "scheme_buy_qty" INTEGER,
  ADD COLUMN IF NOT EXISTS "scheme_free_qty" INTEGER;

CREATE INDEX IF NOT EXISTS "products_wholesaler_barcode_idx"
  ON "products"("wholesaler_id", "barcode");

ALTER TABLE "orders"
  ADD COLUMN IF NOT EXISTS "taxable_subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "cgst_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "sgst_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "igst_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "tax_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "payment_reference" TEXT,
  ADD COLUMN IF NOT EXISTS "due_date" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "delivery_otp_enc" TEXT,
  ADD COLUMN IF NOT EXISTS "delivery_otp_hash" TEXT,
  ADD COLUMN IF NOT EXISTS "delivery_otp_verified_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "delivery_proof_url" TEXT,
  ADD COLUMN IF NOT EXISTS "delivered_by_profile_id" TEXT;

-- Backfill taxable_subtotal cleanly for existing orders
UPDATE "orders"
SET "taxable_subtotal" = GREATEST(0, "subtotal" - "discount_total")
WHERE "taxable_subtotal" = 0 AND "subtotal" > 0;

ALTER TABLE "order_items"
  ADD COLUMN IF NOT EXISTS "free_qty" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "hsn_code" TEXT,
  ADD COLUMN IF NOT EXISTS "gst_rate" DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "taxable_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "gst_amount" DECIMAL(12,2) NOT NULL DEFAULT 0;

UPDATE "order_items"
SET "taxable_amount" = "line_total"
WHERE "taxable_amount" = 0 AND "line_total" > 0;

ALTER TABLE "sales_representatives"
  ADD COLUMN IF NOT EXISTS "profile_id" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "sales_representatives_profile_id_key"
  ON "sales_representatives"("profile_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sales_representatives_profile_id_fkey'
  ) THEN
    ALTER TABLE "sales_representatives"
      ADD CONSTRAINT "sales_representatives_profile_id_fkey"
      FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

ALTER TABLE "shop_visits"
  ADD COLUMN IF NOT EXISTS "visit_latitude" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "visit_longitude" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "distance_meters" INTEGER,
  ADD COLUMN IF NOT EXISTS "collection_amount" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "collection_mode" "PaymentMethod";

ALTER TABLE "khata_accounts"
  ADD COLUMN IF NOT EXISTS "credit_limit" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "payment_terms_days" INTEGER NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS "last_reminder_sent_at" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "inventory_batches" (
  "id" TEXT NOT NULL,
  "inventory_id" TEXT NOT NULL,
  "product_id" TEXT NOT NULL,
  "wholesaler_id" TEXT NOT NULL,
  "batch_number" TEXT NOT NULL,
  "mfg_date" TIMESTAMP(3),
  "expiry_date" TIMESTAMP(3),
  "quantity_total" INTEGER NOT NULL,
  "quantity_remaining" INTEGER NOT NULL,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "inventory_batches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "inventory_batches_inventory_id_fkey" FOREIGN KEY ("inventory_id") REFERENCES "inventory"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "inventory_batches_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "inventory_batches_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "inventory_batches_product_batch_key"
  ON "inventory_batches"("product_id", "batch_number");
CREATE INDEX IF NOT EXISTS "inventory_batches_inventory_id_idx"
  ON "inventory_batches"("inventory_id");
CREATE INDEX IF NOT EXISTS "inventory_batches_wholesaler_expiry_idx"
  ON "inventory_batches"("wholesaler_id", "expiry_date");
CREATE INDEX IF NOT EXISTS "inventory_batches_product_expiry_idx"
  ON "inventory_batches"("product_id", "expiry_date");

CREATE TABLE IF NOT EXISTS "khata_settlements" (
  "id" TEXT NOT NULL,
  "settlement_number" TEXT NOT NULL,
  "khata_account_id" TEXT NOT NULL,
  "wholesaler_id" TEXT NOT NULL,
  "shopkeeper_id" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "payment_mode" "PaymentMethod" NOT NULL DEFAULT 'UPI',
  "utr_reference" TEXT NOT NULL,
  "notes" TEXT,
  "proof_url" TEXT,
  "status" "SettlementStatus" NOT NULL DEFAULT 'PENDING',
  "submitted_by_profile_id" TEXT NOT NULL,
  "verified_by_profile_id" TEXT,
  "verified_at" TIMESTAMP(3),
  "rejection_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "khata_settlements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "khata_settlements_khata_account_id_fkey" FOREIGN KEY ("khata_account_id") REFERENCES "khata_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "khata_settlements_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "khata_settlements_shopkeeper_id_fkey" FOREIGN KEY ("shopkeeper_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "khata_settlements_submitted_by_fkey" FOREIGN KEY ("submitted_by_profile_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "khata_settlements_verified_by_fkey" FOREIGN KEY ("verified_by_profile_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "khata_settlements_number_key" ON "khata_settlements"("settlement_number");
CREATE INDEX IF NOT EXISTS "khata_settlements_khata_status_idx" ON "khata_settlements"("khata_account_id", "status");
CREATE INDEX IF NOT EXISTS "khata_settlements_wholesaler_status_idx" ON "khata_settlements"("wholesaler_id", "status");
CREATE INDEX IF NOT EXISTS "khata_settlements_shopkeeper_status_idx" ON "khata_settlements"("shopkeeper_id", "status");

CREATE TABLE IF NOT EXISTS "return_requests" (
  "id" TEXT NOT NULL,
  "return_number" TEXT NOT NULL,
  "credit_note_number" TEXT,
  "order_id" TEXT NOT NULL,
  "wholesaler_id" TEXT NOT NULL,
  "shopkeeper_id" TEXT NOT NULL,
  "reason" "ReturnReason" NOT NULL,
  "notes" TEXT,
  "evidence_url" TEXT,
  "items" JSONB NOT NULL,
  "credit_amount" DECIMAL(12,2) NOT NULL,
  "status" "ReturnStatus" NOT NULL DEFAULT 'PENDING',
  "wholesaler_note" TEXT,
  "requested_by_profile_id" TEXT NOT NULL,
  "resolved_by_profile_id" TEXT,
  "resolved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "return_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "return_requests_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "return_requests_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "return_requests_shopkeeper_id_fkey" FOREIGN KEY ("shopkeeper_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "return_requests_requested_by_fkey" FOREIGN KEY ("requested_by_profile_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "return_requests_resolved_by_fkey" FOREIGN KEY ("resolved_by_profile_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "return_requests_number_key" ON "return_requests"("return_number");
CREATE UNIQUE INDEX IF NOT EXISTS "return_requests_credit_note_key" ON "return_requests"("credit_note_number");
CREATE INDEX IF NOT EXISTS "return_requests_order_id_idx" ON "return_requests"("order_id");
CREATE INDEX IF NOT EXISTS "return_requests_wholesaler_status_idx" ON "return_requests"("wholesaler_id", "status");
CREATE INDEX IF NOT EXISTS "return_requests_shopkeeper_status_idx" ON "return_requests"("shopkeeper_id", "status");

CREATE TABLE IF NOT EXISTS "order_templates" (
  "id" TEXT NOT NULL,
  "shopkeeper_id" TEXT NOT NULL,
  "wholesaler_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "items" JSONB NOT NULL,
  "last_used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "order_templates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "order_templates_shopkeeper_id_fkey" FOREIGN KEY ("shopkeeper_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "order_templates_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "order_templates_shopkeeper_idx" ON "order_templates"("shopkeeper_id");
CREATE INDEX IF NOT EXISTS "order_templates_wholesaler_idx" ON "order_templates"("wholesaler_id");

-- Grant privileges to vyapar_app role on new tables
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  "inventory_batches",
  "khata_settlements",
  "return_requests",
  "order_templates"
TO vyapar_app;

-- Enable Row-Level Security on all new multi-tenant tables
ALTER TABLE "inventory_batches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "khata_settlements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "return_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "order_templates" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS inventory_batches_tenant_policy ON "inventory_batches";
CREATE POLICY inventory_batches_tenant_policy ON "inventory_batches"
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
  );

DROP POLICY IF EXISTS khata_settlements_tenant_policy ON "khata_settlements";
CREATE POLICY khata_settlements_tenant_policy ON "khata_settlements"
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
    OR shopkeeper_id = current_setting('app.current_business_id', true)
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
    OR shopkeeper_id = current_setting('app.current_business_id', true)
  );

DROP POLICY IF EXISTS return_requests_tenant_policy ON "return_requests";
CREATE POLICY return_requests_tenant_policy ON "return_requests"
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
    OR shopkeeper_id = current_setting('app.current_business_id', true)
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
    OR shopkeeper_id = current_setting('app.current_business_id', true)
  );

DROP POLICY IF EXISTS order_templates_tenant_policy ON "order_templates";
CREATE POLICY order_templates_tenant_policy ON "order_templates"
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR shopkeeper_id = current_setting('app.current_business_id', true)
    OR wholesaler_id = current_setting('app.current_business_id', true)
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR shopkeeper_id = current_setting('app.current_business_id', true)
  );
