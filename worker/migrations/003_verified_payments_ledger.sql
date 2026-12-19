-- Verified Paystack order payments and immutable accounting records.
-- This migration is NOT applied automatically. Back up and review before production use.

BEGIN;

ALTER TABLE trapa_orders
  ADD COLUMN IF NOT EXISTS customer_email TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_provider TEXT,
  ADD COLUMN IF NOT EXISTS payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS payment_authorization_url TEXT,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS trapa_orders_payment_reference_unique
  ON trapa_orders (payment_reference)
  WHERE payment_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS trapa_payment_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('paystack')),
  provider_transaction_id TEXT NOT NULL,
  provider_reference TEXT NOT NULL,
  order_id BIGINT NOT NULL REFERENCES trapa_orders(id) ON DELETE RESTRICT,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  provider_fee_cents BIGINT NOT NULL DEFAULT 0 CHECK (provider_fee_cents >= 0),
  currency CHAR(3) NOT NULL CHECK (currency = 'ZAR'),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_payment_provider_tx_unique UNIQUE (provider, provider_transaction_id),
  CONSTRAINT trapa_payment_reference_unique UNIQUE (provider, provider_reference)
);

CREATE TABLE IF NOT EXISTS trapa_payment_ledger (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE RESTRICT,
  order_id BIGINT NOT NULL REFERENCES trapa_orders(id) ON DELETE RESTRICT,
  payment_event_id BIGINT NOT NULL UNIQUE REFERENCES trapa_payment_events(id) ON DELETE RESTRICT,
  gross_cents BIGINT NOT NULL CHECK (gross_cents > 0),
  provider_fee_cents BIGINT NOT NULL DEFAULT 0 CHECK (provider_fee_cents >= 0),
  net_cents BIGINT NOT NULL CHECK (net_cents >= 0),
  currency CHAR(3) NOT NULL CHECK (currency = 'ZAR'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_payment_ledger_amounts CHECK (gross_cents = provider_fee_cents + net_cents)
);

CREATE INDEX IF NOT EXISTS trapa_payment_ledger_owner_created_idx
  ON trapa_payment_ledger (user_id, created_at DESC, id DESC);

COMMIT;
