-- Shared fixed-window rate-limit counters for multi-replica deployments.
-- This migration is intentionally NOT applied by application startup.
-- Back up the database and apply through a controlled staging-first process.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL,
  hit_count INTEGER NOT NULL CHECK (hit_count >= 1),
  expires_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT trapa_rate_limit_bucket_key_hash CHECK (bucket_key ~ '^[a-f0-9]{64}$'),
  CONSTRAINT trapa_rate_limit_bucket_expiry CHECK (expires_at > window_started_at)
);

CREATE INDEX IF NOT EXISTS trapa_rate_limit_buckets_expiry_idx
  ON trapa_rate_limit_buckets (expires_at);

COMMIT;
