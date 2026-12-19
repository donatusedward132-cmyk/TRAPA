-- Verified Paystack refunds for TRAPA-owned digital product sales.
-- Refunds are separate from gross sale records and reduce founder receipt totals.
-- Apply only after review, backup and explicit production approval.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_platform_revenue_refunds (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider = 'paystack'),
  provider_refund_id TEXT NOT NULL,
  provider_refund_reference TEXT NOT NULL,
  order_id BIGINT NOT NULL REFERENCES trapa_digital_product_orders(id),
  provider_transaction_id TEXT NOT NULL,
  refund_cents BIGINT NOT NULL CHECK (refund_cents > 0),
  currency CHAR(3) NOT NULL CHECK (currency = 'ZAR'),
  verified_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_platform_refund_id_unique UNIQUE (provider, provider_refund_id),
  CONSTRAINT trapa_platform_refund_reference_unique UNIQUE (provider, provider_refund_reference)
);

CREATE INDEX IF NOT EXISTS trapa_platform_revenue_refunds_order_idx
  ON trapa_platform_revenue_refunds (order_id, verified_at DESC);

COMMIT;
