-- TRAPA browser push subscription storage.
-- Depends on 001_user_accounts_and_projects.sql and a future authenticated
-- account implementation. This migration is NOT applied automatically.
-- Encrypt endpoint and Web Push keys with a server-held encryption key before
-- inserting; never store raw subscription secrets in plaintext.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_push_subscriptions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE CASCADE,
  endpoint_hash BYTEA NOT NULL UNIQUE,
  endpoint_ciphertext BYTEA NOT NULL,
  p256dh_ciphertext BYTEA NOT NULL,
  auth_ciphertext BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  CONSTRAINT trapa_push_endpoint_hash_length CHECK (octet_length(endpoint_hash) = 32),
  CONSTRAINT trapa_push_endpoint_ciphertext_size CHECK (octet_length(endpoint_ciphertext) BETWEEN 29 AND 8192),
  CONSTRAINT trapa_push_p256dh_ciphertext_size CHECK (octet_length(p256dh_ciphertext) BETWEEN 29 AND 1024),
  CONSTRAINT trapa_push_auth_ciphertext_size CHECK (octet_length(auth_ciphertext) BETWEEN 29 AND 1024)
);

CREATE INDEX IF NOT EXISTS trapa_push_subscriptions_user_active_idx
  ON trapa_push_subscriptions (user_id, created_at DESC)
  WHERE revoked_at IS NULL;

COMMIT;
