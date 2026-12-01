ALTER TABLE business_claim_requests
  ADD COLUMN IF NOT EXISTS review_comment text;

UPDATE business_claim_requests
SET
  review_comment = comment,
  comment = NULL
WHERE status <> 'pending'
  AND review_comment IS NULL
  AND comment IS NOT NULL;
