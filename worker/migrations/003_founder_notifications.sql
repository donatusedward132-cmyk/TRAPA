-- Additive founder notification storage. Apply only after a reviewed backup.
BEGIN;

-- TRAPA founder notification infrastructure, separate from customer-account push subscriptions.
-- This migration only creates storage. Push delivery remains disabled until the
-- authenticated API routes, encryption, VAPID sender and dispatch worker are deployed.
-- Never store raw Web Push endpoints or subscription keys: encrypt them with
-- TRAPA_PUSH_ENCRYPTION_KEY before insert and decrypt only inside the sender.

CREATE TABLE IF NOT EXISTS trapa_founder_notification_preferences (
  founder_login TEXT PRIMARY KEY,
  financial_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  operational_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  push_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trapa_founder_push_subscriptions (
  id BIGSERIAL PRIMARY KEY,
  founder_login TEXT NOT NULL,
  endpoint_hash CHAR(64) NOT NULL UNIQUE,
  endpoint_ciphertext TEXT NOT NULL,
  p256dh_ciphertext TEXT NOT NULL,
  auth_ciphertext TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  disabled_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS trapa_founder_push_subscriptions_active_idx
  ON trapa_founder_push_subscriptions (founder_login, last_seen_at DESC)
  WHERE disabled_at IS NULL;

CREATE TABLE IF NOT EXISTS trapa_founder_notifications (
  id BIGSERIAL PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE,
  founder_login TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('financial','operational','approval')),
  event_type TEXT NOT NULL CHECK (event_type IN (
    'payment_settled','trapa_share_recorded','order_completed',
    'refund_or_chargeback','approval_required','system_issue','test'
  )),
  title TEXT NOT NULL CHECK (char_length(title) <= 60),
  body TEXT NOT NULL CHECK (char_length(body) <= 180),
  dashboard_path TEXT NOT NULL DEFAULT '/founder',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ,
  CHECK (dashboard_path LIKE '/founder%')
);

CREATE INDEX IF NOT EXISTS trapa_founder_notifications_unread_idx
  ON trapa_founder_notifications (founder_login, created_at DESC)
  WHERE read_at IS NULL;

CREATE TABLE IF NOT EXISTS trapa_notification_outbox (
  id BIGSERIAL PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE,
  founder_login TEXT NOT NULL,
  notification_id BIGINT NOT NULL REFERENCES trapa_founder_notifications(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','sending','sent','failed','cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  last_error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS trapa_notification_outbox_ready_idx
  ON trapa_notification_outbox (available_at, created_at)
  WHERE status IN ('queued','failed');

COMMIT;
