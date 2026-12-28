-- Additional audit fields and unmatched-notification quarantine for PayFast ITNs.
-- Only notifications already validated locally and confirmed by PayFast may reach
-- this repository. Never store the raw ITN body, card data, or secrets.
-- NOT applied automatically; requires explicit review and controlled rollout.

BEGIN;

ALTER TABLE trapa_payment_events
  ADD COLUMN IF NOT EXISTS provider_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS reconciliation_status TEXT NOT NULL DEFAULT 'accepted'
    CHECK (reconciliation_status IN ('accepted', 'manual_review')),
  ADD COLUMN IF NOT EXISTS reconciliation_reason TEXT;

ALTER TABLE trapa_payment_events
  ADD CONSTRAINT trapa_payment_event_provider_id_length
  CHECK (
    provider_payment_id IS NULL
    OR char_length(provider_payment_id) BETWEEN 1 AND 64
  );

ALTER TABLE trapa_payment_events
  ADD CONSTRAINT trapa_payment_event_reconciliation_reason
  CHECK (
    (reconciliation_status = 'manual_review') = (reconciliation_reason IS NOT NULL)
    AND (
      reconciliation_reason IS NULL
      OR char_length(reconciliation_reason) BETWEEN 1 AND 160
    )
  );

CREATE INDEX IF NOT EXISTS trapa_payment_events_provider_id_idx
  ON trapa_payment_events (provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS trapa_payment_unmatched_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_fingerprint BYTEA NOT NULL UNIQUE,
  provider_payment_id TEXT NOT NULL,
  provider_status TEXT NOT NULL CHECK (provider_status IN ('COMPLETE', 'CANCELLED')),
  gross_cents BIGINT NOT NULL CHECK (gross_cents >= 0),
  fee_cents BIGINT NOT NULL,
  net_cents BIGINT NOT NULL CHECK (net_cents >= 0),
  merchant_id TEXT NOT NULL CHECK (char_length(merchant_id) BETWEEN 1 AND 32),
  source_host TEXT NOT NULL CHECK (source_host IN (
    'www.payfast.co.za', 'w1w.payfast.co.za', 'w2w.payfast.co.za', 'sandbox.payfast.co.za'
  )),
  reason TEXT NOT NULL CHECK (reason IN ('unknown_attempt', 'invalid_order_amount', 'invalid_amount_reconciliation')),
  verified_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_payment_unmatched_fingerprint_length CHECK (octet_length(event_fingerprint) = 32),
  CONSTRAINT trapa_payment_unmatched_provider_id_length CHECK (char_length(provider_payment_id) BETWEEN 1 AND 64)
);

CREATE INDEX IF NOT EXISTS trapa_payment_unmatched_received_idx
  ON trapa_payment_unmatched_events (received_at DESC, id DESC);

COMMIT;
