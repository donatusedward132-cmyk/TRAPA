-- Extend the payment order lifecycle so verified late or conflicting provider
-- notifications can be retained for reconciliation without falsely marking them paid.
-- NOT applied automatically. Requires explicit review, backup and controlled rollout.

BEGIN;

ALTER TABLE trapa_payment_orders
  DROP CONSTRAINT IF EXISTS trapa_payment_orders_status_check;

ALTER TABLE trapa_payment_orders
  ADD CONSTRAINT trapa_payment_orders_status_check
  CHECK (status IN (
    'pending', 'paid', 'cancelled', 'failed', 'expired',
    'refunded', 'reversed', 'manual_review'
  ));

ALTER TABLE trapa_payment_orders
  ADD COLUMN IF NOT EXISTS manual_review_reason TEXT;

ALTER TABLE trapa_payment_orders
  ADD CONSTRAINT trapa_payment_order_manual_review_reason
  CHECK (
    (status = 'manual_review') = (manual_review_reason IS NOT NULL)
    AND (
      manual_review_reason IS NULL
      OR char_length(manual_review_reason) BETWEEN 1 AND 160
    )
  );

CREATE INDEX IF NOT EXISTS trapa_payment_orders_manual_review_idx
  ON trapa_payment_orders (created_at DESC, id DESC)
  WHERE status = 'manual_review';

COMMIT;
