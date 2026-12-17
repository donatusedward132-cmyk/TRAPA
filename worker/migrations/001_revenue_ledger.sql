-- TRAPA revenue ledger foundation.
-- Only verified payment-provider events may create/update rows in this ledger.
-- Amounts are stored in minor units (e.g. cents) to avoid floating-point money errors.

CREATE TABLE IF NOT EXISTS trapa_payment_events (
  id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_event_id TEXT NOT NULL,
  provider_payment_id TEXT,
  business_name TEXT,
  currency CHAR(3) NOT NULL,
  gross_amount_minor BIGINT NOT NULL CHECK (gross_amount_minor >= 0),
  provider_fee_minor BIGINT NOT NULL DEFAULT 0 CHECK (provider_fee_minor >= 0),
  status TEXT NOT NULL CHECK (status IN ('pending','paid','failed','refunded','partially_refunded')),
  verified_at TIMESTAMPTZ,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, provider_event_id)
);

CREATE INDEX IF NOT EXISTS trapa_payment_events_paid_date_idx
  ON trapa_payment_events (occurred_at DESC)
  WHERE status = 'paid';

CREATE TABLE IF NOT EXISTS trapa_revenue_allocations (
  id BIGSERIAL PRIMARY KEY,
  payment_event_id BIGINT NOT NULL REFERENCES trapa_payment_events(id) ON DELETE RESTRICT,
  beneficiary_type TEXT NOT NULL CHECK (beneficiary_type IN ('trapa','ai_provider','referral_partner','advertising_partner','payment_provider')),
  beneficiary_name TEXT NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
  currency CHAR(3) NOT NULL,
  status TEXT NOT NULL DEFAULT 'calculated' CHECK (status IN ('calculated','approved','paid','cancelled')),
  payout_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS trapa_revenue_allocations_status_idx
  ON trapa_revenue_allocations (status, created_at DESC);

CREATE TABLE IF NOT EXISTS trapa_business_applications (
  id BIGSERIAL PRIMARY KEY,
  business_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  website_url TEXT,
  business_type TEXT NOT NULL,
  requested_service TEXT NOT NULL,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','reviewing','approved','declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS trapa_business_applications_created_idx
  ON trapa_business_applications (created_at DESC);
