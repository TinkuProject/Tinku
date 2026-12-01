ALTER TABLE warehouses
  ADD COLUMN IF NOT EXISTS review_comment text,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_warehouses_reviewed_by
  ON warehouses(reviewed_by)
  WHERE reviewed_by IS NOT NULL;
