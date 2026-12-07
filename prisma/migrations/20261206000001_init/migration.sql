-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'WHOLESALER', 'SHOPKEEPER');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED');

-- CreateEnum
CREATE TYPE "BusinessType" AS ENUM ('WHOLESALER', 'SHOPKEEPER');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ConnectionStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "OrderSource" AS ENUM ('CATALOGUE', 'OFFER', 'RESTOCK', 'SALES_REP', 'REORDER');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'PROCESSING', 'DISPATCHED', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CREDIT', 'CASH', 'UPI', 'BANK_TRANSFER');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PARTIAL', 'PAID');

-- CreateEnum
CREATE TYPE "OfferType" AS ENUM ('NEW_ARRIVAL', 'DISCOUNT', 'BULK_DEAL', 'ANNOUNCEMENT');

-- CreateEnum
CREATE TYPE "OfferResponseStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "RestockStatus" AS ENUM ('PENDING', 'QUOTED', 'ACCEPTED', 'REJECTED', 'CONVERTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VisitStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'MISSED', 'FOLLOW_UP_NEEDED');

-- CreateEnum
CREATE TYPE "KhataTxType" AS ENUM ('DEBIT', 'CREDIT', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('ORDER_NEW', 'ORDER_STATUS', 'NEW_PRODUCT', 'OFFER', 'RESTOCK_REQUEST', 'RESTOCK_RESPONSE', 'CONNECTION_REQUEST', 'CONNECTION_ACCEPTED', 'SYSTEM');

-- CreateEnum
CREATE TYPE "ComplaintStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED');

-- CreateTable
CREATE TABLE "profiles" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "avatar_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "businesses" (
    "id" TEXT NOT NULL,
    "owner_profile_id" TEXT NOT NULL,
    "type" "BusinessType" NOT NULL,
    "business_name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "gst_number" TEXT,
    "license_number" TEXT,
    "description" TEXT,
    "address" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "pincode" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "logo_url" TEXT,
    "verification_status" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
    "verified_at" TIMESTAMP(3),
    "verified_by" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "minimum_order_value" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "businesses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_categories" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "image_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" TEXT NOT NULL,
    "wholesaler_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "sku" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "brand" TEXT NOT NULL,
    "image_url" TEXT,
    "selling_price" DECIMAL(12,2) NOT NULL,
    "mrp" DECIMAL(12,2),
    "unit" TEXT NOT NULL DEFAULT 'piece',
    "min_order_qty" INTEGER NOT NULL DEFAULT 1,
    "is_new_arrival" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "catalog_group" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "wholesaler_id" TEXT NOT NULL,
    "quantity_available" INTEGER NOT NULL DEFAULT 0,
    "low_stock_threshold" INTEGER NOT NULL DEFAULT 10,
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "last_restocked_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shopkeeper_wholesaler_connections" (
    "id" TEXT NOT NULL,
    "wholesaler_id" TEXT NOT NULL,
    "shopkeeper_id" TEXT NOT NULL,
    "status" "ConnectionStatus" NOT NULL DEFAULT 'PENDING',
    "initiated_by" "BusinessType" NOT NULL,
    "notes" TEXT,
    "accepted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shopkeeper_wholesaler_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" TEXT NOT NULL,
    "order_number" TEXT NOT NULL,
    "wholesaler_id" TEXT NOT NULL,
    "shopkeeper_id" TEXT NOT NULL,
    "sales_rep_id" TEXT,
    "source" "OrderSource" NOT NULL DEFAULT 'CATALOGUE',
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "subtotal" DECIMAL(12,2) NOT NULL,
    "discount_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(12,2) NOT NULL,
    "payment_method" "PaymentMethod" NOT NULL DEFAULT 'CREDIT',
    "payment_status" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "notes" TEXT,
    "rejection_reason" TEXT,
    "delivery_address" TEXT,
    "tracking_number" TEXT,
    "transporter_name" TEXT,
    "vehicle_number" TEXT,
    "driver_phone" TEXT,
    "estimated_delivery_date" TIMESTAMP(3),
    "delivery_note" TEXT,
    "accepted_at" TIMESTAMP(3),
    "dispatched_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "product_id" TEXT,
    "product_name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "line_total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_tracking_events" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_tracking_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_offers" (
    "id" TEXT NOT NULL,
    "wholesaler_id" TEXT NOT NULL,
    "product_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "offer_type" "OfferType" NOT NULL DEFAULT 'DISCOUNT',
    "original_price" DECIMAL(12,2),
    "offer_price" DECIMAL(12,2),
    "discount_percent" DECIMAL(5,2),
    "min_quantity" INTEGER NOT NULL DEFAULT 1,
    "valid_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valid_until" TIMESTAMP(3) NOT NULL,
    "target_all_connected" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offer_recipients" (
    "id" TEXT NOT NULL,
    "offer_id" TEXT NOT NULL,
    "shopkeeper_id" TEXT NOT NULL,
    "response_status" "OfferResponseStatus" NOT NULL DEFAULT 'PENDING',
    "requested_quantity" INTEGER,
    "order_id" TEXT,
    "responded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offer_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restock_requests" (
    "id" TEXT NOT NULL,
    "request_number" TEXT NOT NULL,
    "wholesaler_id" TEXT NOT NULL,
    "shopkeeper_id" TEXT NOT NULL,
    "product_id" TEXT,
    "custom_product_name" TEXT,
    "custom_description" TEXT,
    "unit" TEXT NOT NULL DEFAULT 'piece',
    "requested_qty" INTEGER NOT NULL,
    "notes" TEXT,
    "status" "RestockStatus" NOT NULL DEFAULT 'PENDING',
    "available_qty" INTEGER,
    "quoted_unit_price" DECIMAL(12,2),
    "wholesaler_response" TEXT,
    "responded_at" TIMESTAMP(3),
    "converted_order_id" TEXT,
    "confirmed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "restock_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sales_representatives" (
    "id" TEXT NOT NULL,
    "wholesaler_id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "employee_code" TEXT,
    "territory" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sales_representatives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shop_assignments" (
    "id" TEXT NOT NULL,
    "wholesaler_id" TEXT NOT NULL,
    "sales_rep_id" TEXT NOT NULL,
    "shopkeeper_id" TEXT NOT NULL,
    "visit_day" TEXT,
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shop_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shop_visits" (
    "id" TEXT NOT NULL,
    "wholesaler_id" TEXT NOT NULL,
    "sales_rep_id" TEXT NOT NULL,
    "shopkeeper_id" TEXT NOT NULL,
    "visit_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "VisitStatus" NOT NULL DEFAULT 'COMPLETED',
    "purpose" TEXT NOT NULL,
    "notes" TEXT,
    "follow_up_date" TIMESTAMP(3),
    "collected_order_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shop_visits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "khata_accounts" (
    "id" TEXT NOT NULL,
    "wholesaler_id" TEXT NOT NULL,
    "shopkeeper_id" TEXT NOT NULL,
    "outstanding_balance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_billed" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_paid" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "last_transaction_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "khata_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "khata_transactions" (
    "id" TEXT NOT NULL,
    "khata_account_id" TEXT NOT NULL,
    "order_id" TEXT,
    "type" "KhataTxType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "payment_mode" "PaymentMethod" NOT NULL DEFAULT 'CREDIT',
    "reference_no" TEXT,
    "description" TEXT NOT NULL,
    "recorded_by_profile_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "khata_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "recipient_profile_id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link_url" TEXT,
    "related_entity_type" TEXT,
    "related_entity_id" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_reviews" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "reviewer_profile_id" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "complaints" (
    "id" TEXT NOT NULL,
    "reporter_profile_id" TEXT NOT NULL,
    "reported_business_id" TEXT,
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "status" "ComplaintStatus" NOT NULL DEFAULT 'OPEN',
    "admin_note" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "complaints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" TEXT NOT NULL,
    "profile_id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "profiles_email_key" ON "profiles"("email");

-- CreateIndex
CREATE INDEX "profiles_role_idx" ON "profiles"("role");

-- CreateIndex
CREATE INDEX "profiles_status_idx" ON "profiles"("status");

-- CreateIndex
CREATE UNIQUE INDEX "businesses_owner_profile_id_key" ON "businesses"("owner_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "businesses_slug_key" ON "businesses"("slug");

-- CreateIndex
CREATE INDEX "businesses_type_idx" ON "businesses"("type");

-- CreateIndex
CREATE INDEX "businesses_verification_status_idx" ON "businesses"("verification_status");

-- CreateIndex
CREATE INDEX "businesses_city_state_idx" ON "businesses"("city", "state");

-- CreateIndex
CREATE UNIQUE INDEX "product_categories_name_key" ON "product_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "product_categories_slug_key" ON "product_categories"("slug");

-- CreateIndex
CREATE INDEX "products_wholesaler_id_is_active_idx" ON "products"("wholesaler_id", "is_active");

-- CreateIndex
CREATE INDEX "products_category_id_idx" ON "products"("category_id");

-- CreateIndex
CREATE INDEX "products_is_new_arrival_idx" ON "products"("is_new_arrival");

-- CreateIndex
CREATE UNIQUE INDEX "products_wholesaler_id_sku_key" ON "products"("wholesaler_id", "sku");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_product_id_key" ON "inventory"("product_id");

-- CreateIndex
CREATE INDEX "inventory_wholesaler_id_idx" ON "inventory"("wholesaler_id");

-- CreateIndex
CREATE INDEX "shopkeeper_wholesaler_connections_wholesaler_id_status_idx" ON "shopkeeper_wholesaler_connections"("wholesaler_id", "status");

-- CreateIndex
CREATE INDEX "shopkeeper_wholesaler_connections_shopkeeper_id_status_idx" ON "shopkeeper_wholesaler_connections"("shopkeeper_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "shopkeeper_wholesaler_connections_wholesaler_id_shopkeeper__key" ON "shopkeeper_wholesaler_connections"("wholesaler_id", "shopkeeper_id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");

-- CreateIndex
CREATE INDEX "orders_wholesaler_id_status_created_at_idx" ON "orders"("wholesaler_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "orders_shopkeeper_id_status_created_at_idx" ON "orders"("shopkeeper_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "orders_sales_rep_id_idx" ON "orders"("sales_rep_id");

-- CreateIndex
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");

-- CreateIndex
CREATE INDEX "order_items_product_id_idx" ON "order_items"("product_id");

-- CreateIndex
CREATE INDEX "order_tracking_events_order_id_created_at_idx" ON "order_tracking_events"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "product_offers_wholesaler_id_is_active_valid_until_idx" ON "product_offers"("wholesaler_id", "is_active", "valid_until");

-- CreateIndex
CREATE INDEX "offer_recipients_shopkeeper_id_response_status_idx" ON "offer_recipients"("shopkeeper_id", "response_status");

-- CreateIndex
CREATE UNIQUE INDEX "offer_recipients_offer_id_shopkeeper_id_key" ON "offer_recipients"("offer_id", "shopkeeper_id");

-- CreateIndex
CREATE UNIQUE INDEX "restock_requests_request_number_key" ON "restock_requests"("request_number");

-- CreateIndex
CREATE INDEX "restock_requests_wholesaler_id_status_idx" ON "restock_requests"("wholesaler_id", "status");

-- CreateIndex
CREATE INDEX "restock_requests_shopkeeper_id_status_idx" ON "restock_requests"("shopkeeper_id", "status");

-- CreateIndex
CREATE INDEX "sales_representatives_wholesaler_id_idx" ON "sales_representatives"("wholesaler_id");

-- CreateIndex
CREATE INDEX "shop_assignments_wholesaler_id_idx" ON "shop_assignments"("wholesaler_id");

-- CreateIndex
CREATE UNIQUE INDEX "shop_assignments_sales_rep_id_shopkeeper_id_key" ON "shop_assignments"("sales_rep_id", "shopkeeper_id");

-- CreateIndex
CREATE INDEX "shop_visits_wholesaler_id_visit_date_idx" ON "shop_visits"("wholesaler_id", "visit_date");

-- CreateIndex
CREATE INDEX "shop_visits_sales_rep_id_idx" ON "shop_visits"("sales_rep_id");

-- CreateIndex
CREATE INDEX "khata_accounts_wholesaler_id_idx" ON "khata_accounts"("wholesaler_id");

-- CreateIndex
CREATE INDEX "khata_accounts_shopkeeper_id_idx" ON "khata_accounts"("shopkeeper_id");

-- CreateIndex
CREATE UNIQUE INDEX "khata_accounts_wholesaler_id_shopkeeper_id_key" ON "khata_accounts"("wholesaler_id", "shopkeeper_id");

-- CreateIndex
CREATE INDEX "khata_transactions_khata_account_id_created_at_idx" ON "khata_transactions"("khata_account_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_recipient_profile_id_is_read_created_at_idx" ON "notifications"("recipient_profile_id", "is_read", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "business_reviews_business_id_reviewer_profile_id_key" ON "business_reviews"("business_id", "reviewer_profile_id");

-- CreateIndex
CREATE INDEX "complaints_status_idx" ON "complaints"("status");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_key" ON "password_reset_tokens"("token");

-- AddForeignKey
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_owner_profile_id_fkey" FOREIGN KEY ("owner_profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "product_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shopkeeper_wholesaler_connections" ADD CONSTRAINT "shopkeeper_wholesaler_connections_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shopkeeper_wholesaler_connections" ADD CONSTRAINT "shopkeeper_wholesaler_connections_shopkeeper_id_fkey" FOREIGN KEY ("shopkeeper_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_shopkeeper_id_fkey" FOREIGN KEY ("shopkeeper_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_sales_rep_id_fkey" FOREIGN KEY ("sales_rep_id") REFERENCES "sales_representatives"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_tracking_events" ADD CONSTRAINT "order_tracking_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_offers" ADD CONSTRAINT "product_offers_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_offers" ADD CONSTRAINT "product_offers_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_recipients" ADD CONSTRAINT "offer_recipients_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "product_offers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_recipients" ADD CONSTRAINT "offer_recipients_shopkeeper_id_fkey" FOREIGN KEY ("shopkeeper_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "restock_requests" ADD CONSTRAINT "restock_requests_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "restock_requests" ADD CONSTRAINT "restock_requests_shopkeeper_id_fkey" FOREIGN KEY ("shopkeeper_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "restock_requests" ADD CONSTRAINT "restock_requests_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_representatives" ADD CONSTRAINT "sales_representatives_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_assignments" ADD CONSTRAINT "shop_assignments_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_assignments" ADD CONSTRAINT "shop_assignments_sales_rep_id_fkey" FOREIGN KEY ("sales_rep_id") REFERENCES "sales_representatives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_assignments" ADD CONSTRAINT "shop_assignments_shopkeeper_id_fkey" FOREIGN KEY ("shopkeeper_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_visits" ADD CONSTRAINT "shop_visits_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_visits" ADD CONSTRAINT "shop_visits_sales_rep_id_fkey" FOREIGN KEY ("sales_rep_id") REFERENCES "sales_representatives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_visits" ADD CONSTRAINT "shop_visits_shopkeeper_id_fkey" FOREIGN KEY ("shopkeeper_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "khata_accounts" ADD CONSTRAINT "khata_accounts_wholesaler_id_fkey" FOREIGN KEY ("wholesaler_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "khata_accounts" ADD CONSTRAINT "khata_accounts_shopkeeper_id_fkey" FOREIGN KEY ("shopkeeper_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "khata_transactions" ADD CONSTRAINT "khata_transactions_khata_account_id_fkey" FOREIGN KEY ("khata_account_id") REFERENCES "khata_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "khata_transactions" ADD CONSTRAINT "khata_transactions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "khata_transactions" ADD CONSTRAINT "khata_transactions_recorded_by_profile_id_fkey" FOREIGN KEY ("recorded_by_profile_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_profile_id_fkey" FOREIGN KEY ("recipient_profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_reviews" ADD CONSTRAINT "business_reviews_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_reviews" ADD CONSTRAINT "business_reviews_reviewer_profile_id_fkey" FOREIGN KEY ("reviewer_profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_reporter_profile_id_fkey" FOREIGN KEY ("reporter_profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_reported_business_id_fkey" FOREIGN KEY ("reported_business_id") REFERENCES "businesses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

