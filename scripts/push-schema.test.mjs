import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/002_push_subscriptions.sql", import.meta.url), "utf8");

test("push migration is explicit and transaction-wrapped", () => {
  assert.match(sql, /^--[\s\S]*?BEGIN;/);
  assert.match(sql, /COMMIT;\s*$/);
  assert.doesNotMatch(sql, /DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM/i);
  assert.match(sql, /NOT applied automatically/i);
});

test("push subscriptions belong to a TRAPA account and cascade on deletion", () => {
  assert.match(sql, /user_id BIGINT NOT NULL REFERENCES trapa_users\(id\) ON DELETE CASCADE/);
  assert.match(sql, /trapa_push_subscriptions_user_active_idx/);
});

test("subscription endpoint and key material are encrypted at rest", () => {
  assert.match(sql, /endpoint_ciphertext BYTEA NOT NULL/);
  assert.match(sql, /p256dh_ciphertext BYTEA NOT NULL/);
  assert.match(sql, /auth_ciphertext BYTEA NOT NULL/);
  assert.doesNotMatch(sql, /endpoint TEXT|p256dh TEXT|auth TEXT/i);
});

test("endpoint hash is unique and bounded", () => {
  assert.match(sql, /endpoint_hash BYTEA NOT NULL UNIQUE/);
  assert.match(sql, /octet_length\(endpoint_hash\) = 32/);
});

test("subscriptions support revocation and delivery lifecycle", () => {
  assert.match(sql, /revoked_at TIMESTAMPTZ/);
  assert.match(sql, /last_used_at TIMESTAMPTZ/);
  assert.match(sql, /WHERE revoked_at IS NULL/);
});
