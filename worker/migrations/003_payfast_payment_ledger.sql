-- TRAPA payment ledger foundation for PayFast sandbox integration.
-- NOT applied automatically. Requires explicit review, backup and controlled rollout.
-- Amounts are integer cents; raw payment payloads/card data are never stored here.
-- Only server-verified PayFast notifications may be inserted as payment events.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_payment_orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_reference TEXT NOT NULL UNIQUE,
  product_code TEXT NOT NULL CHECK (product_code ~ '^[a-z0-9_-]{1,64}$'),
  -- NULL for seller orders; set only for TRAPA-owned subscriptions or direct sales.
  platform_revenue_type TEXT CHECK (platform_revenue_type IS NULL OR platform_revenue_type IN ('subscription', 'digital_product', 'service')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  currency CHAR(3) NOT NULL DEFAULT 'ZAR' CHECK (currency = 'ZAR'),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'cancelled', 'failed', 'expired', 'refunded', 'reversed')),
  expires_at TIMESTAMPTZ NOT NULL,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_payment_order_reference_length CHECK (char_length(order_reference) BETWEEN 12 AND 128),
  CONSTRAINT trapa_payment_order_expiry CHECK (expires_at > created_at),
  CONSTRAINT trapa_payment_order_paid_timestamp CHECK ((status IN ('paid', 'refunded', 'reversed')) = (paid_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS trapa_payment_orders_dashboard_idx
  ON trapa_payment_orders (created_at DESC, id DESC)
  WHERE status IN ('paid', 'refunded', 'reversed');

CREATE TABLE IF NOT EXISTS trapa_payment_attempts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES trapa_payment_orders(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL CHECK (provider = 'payfast'),
  attempt_reference TEXT NOT NULL UNIQUE,
  provider_payment_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'created'
    CHECK (status IN ('created', 'pending', 'complete', 'cancelled', 'failed', 'refunded', 'reversed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_payment_attempt_reference_length CHECK (char_length(attempt_reference) BETWEEN 12 AND 128),
  CONSTRAINT trapa_payment_provider_id_length CHECK (
    provider_payment_id IS NULL OR char_length(provider_payment_id) BETWEEN 1 AND 64
  )
);

CREATE INDEX IF NOT EXISTS trapa_payment_attempts_order_idx
  ON trapa_payment_attempts (order_id, created_at DESC);

CREATE TABLE IF NOT EXISTS trapa_payment_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  attempt_id BIGINT NOT NULL REFERENCES trapa_payment_attempts(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL CHECK (provider = 'payfast'),
  event_fingerprint BYTEA NOT NULL UNIQUE,
  provider_status TEXT NOT NULL
    CHECK (provider_status IN ('COMPLETE', 'CANCELLED')),
  gross_cents BIGINT NOT NULL CHECK (gross_cents >= 0),
  fee_cents BIGINT NOT NULL,
  net_cents BIGINT NOT NULL CHECK (net_cents >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'ZAR' CHECK (currency = 'ZAR'),
  merchant_id TEXT NOT NULL CHECK (char_length(merchant_id) BETWEEN 1 AND 32),
  source_host TEXT NOT NULL CHECK (source_host IN (
    'www.payfast.co.za', 'w1w.payfast.co.za', 'w2w.payfast.co.za', 'sandbox.payfast.co.za'
  )),
  verified_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_payment_event_fingerprint_length CHECK (octet_length(event_fingerprint) = 32),
  CONSTRAINT trapa_payment_event_amount_reconciliation CHECK (gross_cents + fee_cents = net_cents)
);

CREATE INDEX IF NOT EXISTS trapa_payment_events_attempt_idx
  ON trapa_payment_events (attempt_id, received_at DESC);

COMMIT;
),
  -- NULL for seller orders; set only for TRAPA-owned subscriptions or direct sales.
  platform_revenue_type TEXT CHECK (platform_revenue_type IS NULL OR platform_revenue_type IN ('subscription', 'digital_product', 'service')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  currency CHAR(3) NOT NULL DEFAULT 'ZAR' CHECK (currency = 'ZAR'),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'cancelled', 'failed', 'expired', 'refunded', 'reversed')),
  expires_at TIMESTAMPTZ NOT NULL,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_payment_order_reference_length CHECK (char_length(order_reference) BETWEEN 12 AND 128),
  CONSTRAINT trapa_payment_order_expiry CHECK (expires_at > created_at),
  CONSTRAINT trapa_payment_order_paid_timestamp CHECK ((status IN ('paid', 'refunded', 'reversed')) = (paid_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS trapa_payment_orders_dashboard_idx
  ON trapa_payment_orders (created_at DESC, id DESC)
  WHERE status IN ('paid', 'refunded', 'reversed');

CREATE TABLE IF NOT EXISTS trapa_payment_attempts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES trapa_payment_orders(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL CHECK (provider = 'payfast'),
  attempt_reference TEXT NOT NULL UNIQUE,
  provider_payment_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'created'
    CHECK (status IN ('created', 'pending', 'complete', 'cancelled', 'failed', 'refunded', 'reversed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_payment_attempt_reference_length CHECK (char_length(attempt_reference) BETWEEN 12 AND 128),
  CONSTRAINT trapa_payment_provider_id_length CHECK (
    provider_payment_id IS NULL OR char_length(provider_payment_id) BETWEEN 1 AND 64
  )
);

CREATE INDEX IF NOT EXISTS trapa_payment_attempts_order_idx
  ON trapa_payment_attempts (order_id, created_at DESC);

CREATE TABLE IF NOT EXISTS trapa_payment_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  attempt_id BIGINT NOT NULL REFERENCES trapa_payment_attempts(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL CHECK (provider = 'payfast'),
  event_fingerprint BYTEA NOT NULL UNIQUE,
  provider_status TEXT NOT NULL
    CHECK (provider_status IN ('COMPLETE', 'CANCELLED')),
  gross_cents BIGINT NOT NULL CHECK (gross_cents >= 0),
  fee_cents BIGINT NOT NULL,
  net_cents BIGINT NOT NULL CHECK (net_cents >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'ZAR' CHECK (currency = 'ZAR'),
  merchant_id TEXT NOT NULL CHECK (char_length(merchant_id) BETWEEN 1 AND 32),
  source_host TEXT NOT NULL CHECK (source_host IN (
    'www.payfast.co.za', 'w1w.payfast.co.za', 'w2w.payfast.co.za', 'sandbox.payfast.co.za'
  )),
  verified_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_payment_event_fingerprint_length CHECK (octet_length(event_fingerprint) = 32),
  CONSTRAINT trapa_payment_event_amount_reconciliation CHECK (gross_cents + fee_cents = net_cents)
);

CREATE INDEX IF NOT EXISTS trapa_payment_events_attempt_idx
  ON trapa_payment_events (attempt_id, received_at DESC);

COMMIT;
