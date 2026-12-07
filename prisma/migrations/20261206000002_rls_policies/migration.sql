-- Create application role for tenant-isolated queries (non-superuser, NOBYPASSRLS)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vyapar_app') THEN
    CREATE ROLE vyapar_app NOLOGIN NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO vyapar_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO vyapar_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO vyapar_app;

-- Enable Row-Level Security on multi-tenant & private business tables
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE shopkeeper_wholesaler_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_tracking_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE offer_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE restock_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_representatives ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE khata_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE khata_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaints ENABLE ROW LEVEL SECURITY;

-- Products: Admin OR owning Wholesaler OR connected Shopkeeper (ACCEPTED)
DROP POLICY IF EXISTS products_tenant_policy ON products;
CREATE POLICY products_tenant_policy ON products
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR (
      current_setting('app.current_role', true) = 'WHOLESALER'
      AND wholesaler_id = current_setting('app.current_business_id', true)
    )
    OR (
      current_setting('app.current_role', true) = 'SHOPKEEPER'
      AND EXISTS (
        SELECT 1 FROM shopkeeper_wholesaler_connections c
        WHERE c.wholesaler_id = products.wholesaler_id
          AND c.shopkeeper_id = current_setting('app.current_business_id', true)
          AND c.status = 'ACCEPTED'
      )
    )
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR (
      current_setting('app.current_role', true) = 'WHOLESALER'
      AND wholesaler_id = current_setting('app.current_business_id', true)
    )
  );

-- Inventory: Admin OR owning Wholesaler OR connected Shopkeeper (read-only stock flag check)
DROP POLICY IF EXISTS inventory_tenant_policy ON inventory;
CREATE POLICY inventory_tenant_policy ON inventory
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR (
      current_setting('app.current_role', true) = 'WHOLESALER'
      AND wholesaler_id = current_setting('app.current_business_id', true)
    )
    OR (
      current_setting('app.current_role', true) = 'SHOPKEEPER'
      AND EXISTS (
        SELECT 1 FROM shopkeeper_wholesaler_connections c
        WHERE c.wholesaler_id = inventory.wholesaler_id
          AND c.shopkeeper_id = current_setting('app.current_business_id', true)
          AND c.status = 'ACCEPTED'
      )
    )
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR (
      current_setting('app.current_role', true) = 'WHOLESALER'
      AND wholesaler_id = current_setting('app.current_business_id', true)
    )
  );

-- Connections: Admin OR participating Wholesaler/Shopkeeper
DROP POLICY IF EXISTS connections_tenant_policy ON shopkeeper_wholesaler_connections;
CREATE POLICY connections_tenant_policy ON shopkeeper_wholesaler_connections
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

-- Orders: Admin OR participating Wholesaler/Shopkeeper
DROP POLICY IF EXISTS orders_tenant_policy ON orders;
CREATE POLICY orders_tenant_policy ON orders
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

-- Order items: scoped via parent order
DROP POLICY IF EXISTS order_items_tenant_policy ON order_items;
CREATE POLICY order_items_tenant_policy ON order_items
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_items.order_id
        AND (
          o.wholesaler_id = current_setting('app.current_business_id', true)
          OR o.shopkeeper_id = current_setting('app.current_business_id', true)
        )
    )
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_items.order_id
        AND (
          o.wholesaler_id = current_setting('app.current_business_id', true)
          OR o.shopkeeper_id = current_setting('app.current_business_id', true)
        )
    )
  );

-- Order tracking events: scoped via parent order
DROP POLICY IF EXISTS order_tracking_events_tenant_policy ON order_tracking_events;
CREATE POLICY order_tracking_events_tenant_policy ON order_tracking_events
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_tracking_events.order_id
        AND (
          o.wholesaler_id = current_setting('app.current_business_id', true)
          OR o.shopkeeper_id = current_setting('app.current_business_id', true)
        )
    )
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_tracking_events.order_id
        AND (
          o.wholesaler_id = current_setting('app.current_business_id', true)
          OR o.shopkeeper_id = current_setting('app.current_business_id', true)
        )
    )
  );

-- Product offers: Admin OR owning Wholesaler OR targeted Shopkeeper
DROP POLICY IF EXISTS product_offers_tenant_policy ON product_offers;
CREATE POLICY product_offers_tenant_policy ON product_offers
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
    OR EXISTS (
      SELECT 1 FROM offer_recipients r
      WHERE r.offer_id = product_offers.id
        AND r.shopkeeper_id = current_setting('app.current_business_id', true)
    )
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
  );

-- Offer recipients: Admin OR offer owning Wholesaler OR recipient Shopkeeper
DROP POLICY IF EXISTS offer_recipients_tenant_policy ON offer_recipients;
CREATE POLICY offer_recipients_tenant_policy ON offer_recipients
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR shopkeeper_id = current_setting('app.current_business_id', true)
    OR EXISTS (
      SELECT 1 FROM product_offers po
      WHERE po.id = offer_recipients.offer_id
        AND po.wholesaler_id = current_setting('app.current_business_id', true)
    )
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR shopkeeper_id = current_setting('app.current_business_id', true)
    OR EXISTS (
      SELECT 1 FROM product_offers po
      WHERE po.id = offer_recipients.offer_id
        AND po.wholesaler_id = current_setting('app.current_business_id', true)
    )
  );

-- Restock requests: Admin OR participating Wholesaler/Shopkeeper
DROP POLICY IF EXISTS restock_requests_tenant_policy ON restock_requests;
CREATE POLICY restock_requests_tenant_policy ON restock_requests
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

-- Sales representatives: Admin OR owning Wholesaler
DROP POLICY IF EXISTS sales_reps_tenant_policy ON sales_representatives;
CREATE POLICY sales_reps_tenant_policy ON sales_representatives
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
  );

-- Shop assignments: Admin OR participating Wholesaler/Shopkeeper
DROP POLICY IF EXISTS shop_assignments_tenant_policy ON shop_assignments;
CREATE POLICY shop_assignments_tenant_policy ON shop_assignments
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
    OR shopkeeper_id = current_setting('app.current_business_id', true)
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
  );

-- Shop visits: Admin OR participating Wholesaler/Shopkeeper
DROP POLICY IF EXISTS shop_visits_tenant_policy ON shop_visits;
CREATE POLICY shop_visits_tenant_policy ON shop_visits
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
    OR shopkeeper_id = current_setting('app.current_business_id', true)
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
  );

-- Khata accounts: Admin OR participating Wholesaler/Shopkeeper
DROP POLICY IF EXISTS khata_accounts_tenant_policy ON khata_accounts;
CREATE POLICY khata_accounts_tenant_policy ON khata_accounts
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

-- Khata transactions: scoped via parent khata_account
DROP POLICY IF EXISTS khata_txs_tenant_policy ON khata_transactions;
CREATE POLICY khata_txs_tenant_policy ON khata_transactions
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR EXISTS (
      SELECT 1 FROM khata_accounts k
      WHERE k.id = khata_transactions.khata_account_id
        AND (
          k.wholesaler_id = current_setting('app.current_business_id', true)
          OR k.shopkeeper_id = current_setting('app.current_business_id', true)
        )
    )
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR EXISTS (
      SELECT 1 FROM khata_accounts k
      WHERE k.id = khata_transactions.khata_account_id
        AND (
          k.wholesaler_id = current_setting('app.current_business_id', true)
          OR k.shopkeeper_id = current_setting('app.current_business_id', true)
        )
    )
  );

-- Notifications: recipient profile or Admin
DROP POLICY IF EXISTS notifications_tenant_policy ON notifications;
CREATE POLICY notifications_tenant_policy ON notifications
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR recipient_profile_id = current_setting('app.current_profile_id', true)
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR recipient_profile_id = current_setting('app.current_profile_id', true)
  );

-- Complaints: reporter, reported business, or Admin
DROP POLICY IF EXISTS complaints_tenant_policy ON complaints;
CREATE POLICY complaints_tenant_policy ON complaints
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR reporter_profile_id = current_setting('app.current_profile_id', true)
    OR reported_business_id = current_setting('app.current_business_id', true)
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR reporter_profile_id = current_setting('app.current_profile_id', true)
  );
