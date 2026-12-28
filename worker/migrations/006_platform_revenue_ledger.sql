-- TRAPA-owned revenue only: subscriptions and direct digital product/service sales.
-- This is deliberately separate from seller storefront orders and their ledger.
-- Apply only after review, backup, and explicit production approval.

BEGIN;

-- Migration 003 may already have been applied before the platform revenue
-- classification field was introduced. Add it here as well so existing
-- installations can safely advance without rewriting an applied migration.
ALTER TABLE trapa_payment_orders
  ADD COLUMN IF NOT EXISTS platform_revenue_type TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'trapa_payment_orders_platform_revenue_type_check'
      AND conrelid = 'trapa_payment_orders'::regclass
  ) THEN
    ALTER TABLE trapa_payment_orders
      ADD CONSTRAINT trapa_payment_orders_platform_revenue_type_check
      CHECK (
        platform_revenue_type IS NULL OR
        platform_revenue_type IN ('subscription', 'digital_product', 'service')
      );
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS trapa_platform_revenue_ledger (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('payfast')),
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

-- Deliberately no seller_id/order_id fields: merchant sales are never founder income.
COMMIT;
