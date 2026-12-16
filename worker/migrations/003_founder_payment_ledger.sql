-- TRAPA founder earnings ledger schema foundation.
-- This migration is intentionally NOT applied by application startup.
-- It creates storage only: no payment endpoint, provider integration, or live checkout.
-- Apply only through a reviewed, backed-up, controlled database migration process.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_payment_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider TEXT NOT NULL CHECK (char_length(provider) BETWEEN 2 AND 80),
  provider_account_ref TEXT NOT NULL CHECK (char_length(provider_account_ref) BETWEEN 1 AND 160),
  provider_event_id TEXT NOT NULL CHECK (char_length(provider_event_id) BETWEEN 1 AND 200),
  event_type TEXT NOT NULL CHECK (event_type IN (
    'payment', 'refund', 'dispute', 'reversal', 'fee', 'payout', 'balance_update'
  )),
  verified_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload_sha256 BYTEA NOT NULL,
  CONSTRAINT trapa_payment_event_hash_length CHECK (octet_length(payload_sha256) = 32),
  CONSTRAINT trapa_payment_event_provider_id_unique
    UNIQUE (provider, provider_account_ref, provider_event_id)
);

CREATE INDEX IF NOT EXISTS trapa_payment_events_verified_idx
  ON trapa_payment_events (verified_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS trapa_payment_transactions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider TEXT NOT NULL CHECK (char_length(provider) BETWEEN 2 AND 80),
  provider_account_ref TEXT NOT NULL CHECK (char_length(provider_account_ref) BETWEEN 1 AND 160),
  provider_transaction_id TEXT NOT NULL CHECK (char_length(provider_transaction_id) BETWEEN 1 AND 200),
  currency CHAR(3) NOT NULL CHECK (currency = upper(currency)),
  gross_minor BIGINT NOT NULL CHECK (gross_minor > 0),
  fee_minor BIGINT CHECK (fee_minor IS NULL OR fee_minor >= 0),
  net_minor BIGINT CHECK (net_minor IS NULL OR net_minor >= 0),
  status TEXT NOT NULL CHECK (status IN (
    'pending', 'paid', 'failed', 'partially_refunded', 'refunded', 'disputed', 'reversed'
  )),
  paid_at TIMESTAMPTZ,
  source_event_id BIGINT NOT NULL REFERENCES trapa_payment_events(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_payment_transaction_provider_id_unique
    UNIQUE (provider, provider_account_ref, provider_transaction_id)
);

CREATE INDEX IF NOT EXISTS trapa_payment_transactions_paid_idx
  ON trapa_payment_transactions (paid_at DESC, id DESC)
  WHERE status IN ('paid', 'partially_refunded', 'refunded');

CREATE TABLE IF NOT EXISTS trapa_payment_adjustments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  transaction_id BIGINT REFERENCES trapa_payment_transactions(id) ON DELETE RESTRICT,
  source_event_id BIGINT NOT NULL REFERENCES trapa_payment_events(id) ON DELETE RESTRICT,
  provider_adjustment_id TEXT NOT NULL CHECK (char_length(provider_adjustment_id) BETWEEN 1 AND 200),
  adjustment_type TEXT NOT NULL CHECK (adjustment_type IN (
    'refund', 'dispute', 'reversal', 'fee', 'payout'
  )),
  currency CHAR(3) NOT NULL CHECK (currency = upper(currency)),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_payment_adjustment_provider_id_unique
    UNIQUE (source_event_id, provider_adjustment_id)
);

CREATE INDEX IF NOT EXISTS trapa_payment_adjustments_transaction_idx
  ON trapa_payment_adjustments (transaction_id, occurred_at DESC)
  WHERE transaction_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS trapa_provider_balance_snapshots (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider TEXT NOT NULL CHECK (char_length(provider) BETWEEN 2 AND 80),
  provider_account_ref TEXT NOT NULL CHECK (char_length(provider_account_ref) BETWEEN 1 AND 160),
  currency CHAR(3) NOT NULL CHECK (currency = upper(currency)),
  available_minor BIGINT NOT NULL CHECK (available_minor >= 0),
  pending_minor BIGINT NOT NULL CHECK (pending_minor >= 0),
  reserved_minor BIGINT NOT NULL CHECK (reserved_minor >= 0),
  captured_at TIMESTAMPTZ NOT NULL,
  source_event_id BIGINT REFERENCES trapa_payment_events(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS trapa_provider_balance_latest_idx
  ON trapa_provider_balance_snapshots (
    provider, provider_account_ref, currency, captured_at DESC, id DESC
  );

COMMENT ON TABLE trapa_payment_events IS
  'Only authenticated provider events; store a SHA-256 hash, never raw card data or webhook secrets.';
COMMENT ON TABLE trapa_payment_transactions IS
  'Verified provider payment records. Amounts are integer minor units, never floating point.';
COMMENT ON TABLE trapa_payment_adjustments IS
  'Separate refund, dispute, reversal, fee, and payout records; never count them as new sales.';
COMMENT ON TABLE trapa_provider_balance_snapshots IS
  'Authenticated provider balance snapshots; not a bank balance or a guarantee of instant withdrawal.';

COMMIT;
