-- Private download grants for verified TRAPA-owned digital product orders.
-- Apply only after review, backup and explicit production approval.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_digital_product_download_tokens (
  token_hash CHAR(64) PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES trapa_digital_product_orders(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  email_status TEXT NOT NULL DEFAULT 'pending' CHECK (email_status IN ('pending','sent','failed')),
  email_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS trapa_digital_product_download_order_idx
  ON trapa_digital_product_download_tokens (order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS trapa_digital_product_download_expiry_idx
  ON trapa_digital_product_download_tokens (expires_at)
  WHERE consumed_at IS NULL;

COMMIT;
