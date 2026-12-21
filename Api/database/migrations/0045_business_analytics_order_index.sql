-- Per-business reports join delivered orders without scanning every seller's items.
CREATE INDEX IF NOT EXISTS idx_marketplace_order_items_business_order
  ON marketplace_order_items(business_id, order_id);
