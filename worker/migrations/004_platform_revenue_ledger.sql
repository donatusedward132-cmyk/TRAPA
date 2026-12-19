-- TRAPA-owned revenue only: subscriptions and direct digital product/service sales.
-- This is deliberately separate from merchant storefront orders and their ledger.
-- Apply only after review, backup, and explicit production approval.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_platform_revenue_ledger (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('paystack')),
  provider_transaction_id TEXT NOT NULL,
  provider_reference TEXT NOT NULL,
  revenue_type TEXT NOT NULL CHECK (revenue_type IN ('subscription', 'digital_product', 'service')),
  product_code TEXT NOT NULL CHECK (char_length(product_code) BETWEEN 1 AND 100),
  gross_cents BIGINT NOT NULL CHECK (gross_cents > 0),
  provider_fee_cents BIGINT NOT NULL DEFAULT 0 CHECK (provider_fee_cents >= 0),
  net_cents BIGINT NOT NULL CHECK (net_cents >= 0),
  currency CHAR(3) NOT NULL CHECK (currency = 'ZAR'),
  verified_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_platform_revenue_amounts
    CHECK (gross_cents = provider_fee_cents + net_cents),
  CONSTRAINT trapa_platform_revenue_tx_unique
    UNIQUE (provider, provider_transaction_id),
  CONSTRAINT trapa_platform_revenue_reference_unique
    UNIQUE (provider, provider_reference)
);

CREATE INDEX IF NOT EXISTS trapa_platform_revenue_verified_idx
  ON trapa_platform_revenue_ledger (verified_at DESC, id DESC);

-- Deliberately no storefront user_id/order_id columns: customer merchant revenue
-- must never be counted as TRAPA's own platform earnings.

COMMIT;
