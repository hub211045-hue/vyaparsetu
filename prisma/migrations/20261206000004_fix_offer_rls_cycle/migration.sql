-- Break mutual recursion (42P17) between product_offers and offer_recipients RLS policies.
-- product_offers checks connected shopkeepers via shopkeeper_wholesaler_connections instead of offer_recipients.
DROP POLICY IF EXISTS product_offers_tenant_policy ON product_offers;
CREATE POLICY product_offers_tenant_policy ON product_offers
  USING (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
    OR (
      current_setting('app.current_role', true) = 'SHOPKEEPER'
      AND EXISTS (
        SELECT 1 FROM shopkeeper_wholesaler_connections c
        WHERE c.wholesaler_id = product_offers.wholesaler_id
          AND c.shopkeeper_id = current_setting('app.current_business_id', true)
          AND c.status = 'ACCEPTED'
      )
    )
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'ADMIN'
    OR wholesaler_id = current_setting('app.current_business_id', true)
  );
