-- TRAPA-owned digital product purchases. Keep separate from merchant storefront orders.
-- Apply only after review, backup and explicit production approval.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_digital_product_orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_code TEXT NOT NULL CHECK (product_code = 'business-starter-kit'),
  customer_email TEXT NOT NULL CHECK (char_length(customer_email) BETWEEN 3 AND 254),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  currency CHAR(3) NOT NULL CHECK (currency = 'ZAR'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','refunded')),
  payment_provider TEXT NOT NULL DEFAULT 'paystack' CHECK (payment_provider = 'paystack'),
  payment_reference TEXT NOT NULL UNIQUE,
  payment_authorization_url TEXT,
  provider_transaction_id TEXT UNIQUE,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS trapa_digital_product_orders_email_idx
  ON trapa_digital_product_orders (customer_email, created_at DESC);

COMMIT;
