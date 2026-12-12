-- TRAPA account and private-project storage foundation.
-- This migration is intentionally NOT applied by application startup.
-- Review, backup, and a controlled migration process are required before use.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_users (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  email_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_users_email_normalized CHECK (email = lower(btrim(email))),
  CONSTRAINT trapa_users_email_length CHECK (char_length(email) BETWEEN 3 AND 254)
);

CREATE TABLE IF NOT EXISTS trapa_auth_challenges (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE CASCADE,
  token_hash BYTEA NOT NULL UNIQUE,
  purpose TEXT NOT NULL CHECK (purpose IN ('sign_in', 'verify_email')),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_auth_challenge_hash_length CHECK (octet_length(token_hash) = 32),
  CONSTRAINT trapa_auth_challenge_expiry CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS trapa_auth_challenges_user_created_idx
  ON trapa_auth_challenges (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS trapa_auth_challenges_expiry_idx
  ON trapa_auth_challenges (expires_at)
  WHERE consumed_at IS NULL;
CREATE INDEX IF NOT EXISTS trapa_auth_challenges_user_active_idx
  ON trapa_auth_challenges (user_id, purpose, expires_at DESC)
  WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS trapa_sessions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE CASCADE,
  token_hash BYTEA NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_session_hash_length CHECK (octet_length(token_hash) = 32),
  CONSTRAINT trapa_session_expiry CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS trapa_sessions_user_active_idx
  ON trapa_sessions (user_id, expires_at)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS trapa_projects (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  payload JSONB NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_project_payload_size CHECK (octet_length(payload::text) <= 7000)
);

CREATE INDEX IF NOT EXISTS trapa_projects_user_updated_idx
  ON trapa_projects (user_id, updated_at DESC, id DESC);


-- Shared abuse-control counters. Keys are HMAC digests, never raw IP/email values.
CREATE TABLE IF NOT EXISTS trapa_rate_limits (
  key_hash BYTEA PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL,
  window_expires_at TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count >= 1),
  CONSTRAINT trapa_rate_limit_hash_length CHECK (octet_length(key_hash) = 32),
  CONSTRAINT trapa_rate_limit_window CHECK (window_expires_at > window_started_at)
);

CREATE INDEX IF NOT EXISTS trapa_rate_limits_expiry_idx
  ON trapa_rate_limits (window_expires_at);

COMMIT;
