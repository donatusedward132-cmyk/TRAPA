-- TRAPA paid service-order foundation.
-- No card data or provider secrets are stored here. Checkout and fulfilment must
-- remain disabled until a merchant account, prices and signed webhooks are configured.

CREATE TABLE IF NOT EXISTS trapa_service_orders (
  id BIGSERIAL PRIMARY KEY,
  order_reference TEXT NOT NULL UNIQUE,
  customer_email TEXT NOT NULL,
  service_code TEXT NOT NULL,
  service_input JSONB NOT NULL DEFAULT '{}'::jsonb,
  quoted_amount_minor BIGINT NOT NULL CHECK (quoted_amount_minor > 0),
  currency CHAR(3) NOT NULL,
  status TEXT NOT NULL DEFAULT 'awaiting_payment'
    CHECK (status IN ('awaiting_payment','paid','processing','completed','failed','cancelled','refunded')),
  payment_provider TEXT,
  provider_checkout_reference TEXT,
  provider_payment_reference TEXT,
  result JSONB,
  failure_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (payment_provider, provider_checkout_reference)
);

CREATE INDEX IF NOT EXISTS trapa_service_orders_status_created_idx
  ON trapa_service_orders (status, created_at DESC);

CREATE INDEX IF NOT EXISTS trapa_service_orders_customer_created_idx
  ON trapa_service_orders (customer_email, created_at DESC);

ALTER TABLE trapa_payment_events
  ADD COLUMN IF NOT EXISTS service_order_id BIGINT
  REFERENCES trapa_service_orders(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS trapa_payment_events_order_idx
  ON trapa_payment_events (service_order_id)
  WHERE service_order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS trapa_service_fulfilment_events (
  id BIGSERIAL PRIMARY KEY,
  service_order_id BIGINT NOT NULL REFERENCES trapa_service_orders(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL
    CHECK (event_type IN ('queued','provider_selected','provider_failed','retry_scheduled','quality_checked','delivered','escalated')),
  provider_name TEXT,
  detail JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS trapa_service_fulfilment_order_idx
  ON trapa_service_fulfilment_events (service_order_id, created_at);
