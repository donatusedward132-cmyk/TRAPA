import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/001_user_accounts_and_projects.sql", import.meta.url), "utf8");

test("account migration is explicit and transaction-wrapped", () => {
  assert.match(sql, /^--[\s\S]*?BEGIN;/);
  assert.match(sql, /COMMIT;\s*$/);
  assert.doesNotMatch(sql, /DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM/i);
});

test("users have normalized unique emails and bounded lengths", () => {
  assert.match(sql, /email TEXT NOT NULL UNIQUE/);
  assert.match(sql, /email = lower\(btrim\(email\)\)/);
  assert.match(sql, /char_length\(email\) BETWEEN 3 AND 254/);
});

test("authentication challenges are single-use capable and store only unique SHA-256 hashes", () => {
  assert.match(sql, /token_hash BYTEA NOT NULL UNIQUE/);
  assert.match(sql, /octet_length\(token_hash\) = 32/);
  assert.match(sql, /purpose IN \('sign_in', 'verify_email'\)/);
  assert.match(sql, /consumed_at TIMESTAMPTZ/);
  assert.doesNotMatch(sql, /failed_attempts/);
  assert.match(sql, /expires_at > created_at/);
});

test("sessions store unique token hashes and support expiry and revocation", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_sessions/);
  assert.match(sql, /token_hash BYTEA NOT NULL UNIQUE/);
  assert.match(sql, /revoked_at TIMESTAMPTZ/);
  assert.match(sql, /trapa_sessions_user_active_idx/);
});

test("projects are owned by a user and have bounded payloads", () => {
  assert.match(sql, /user_id BIGINT NOT NULL REFERENCES trapa_users\(id\) ON DELETE CASCADE/);
  assert.match(sql, /payload JSONB NOT NULL CHECK \(jsonb_typeof\(payload\) = 'object'\)/);
  assert.match(sql, /octet_length\(payload::text\) <= 7000/);
  assert.match(sql, /trapa_projects_user_updated_idx/);
});

test("user-owned records cascade on account deletion", () => {
  const ownedTables = sql.match(/REFERENCES trapa_users\(id\) ON DELETE CASCADE/g) || [];
  assert.equal(ownedTables.length, 3);
});


test("shared rate-limit counters store only bounded HMAC keys and support expiry cleanup", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS trapa_rate_limits/);
  assert.match(sql, /key_hash BYTEA PRIMARY KEY/);
  assert.match(sql, /octet_length\(key_hash\) = 32/);
  assert.match(sql, /request_count INTEGER NOT NULL CHECK \(request_count >= 1\)/);
  assert.match(sql, /trapa_rate_limits_expiry_idx/);
});
