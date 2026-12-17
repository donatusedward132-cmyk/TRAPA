import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../worker/migrations/003_founder_notifications.sql", import.meta.url), "utf8");

test("founder notifications use separate OAuth-founder subscription storage", () => {
  assert.match(sql, /trapa_founder_push_subscriptions/);
  assert.doesNotMatch(sql, /CREATE TABLE IF NOT EXISTS trapa_push_subscriptions\s*\(/);
  assert.match(sql, /founder_login TEXT NOT NULL/);
});

test("push subscription secrets are represented only as encrypted fields", () => {
  assert.match(sql, /endpoint_ciphertext TEXT NOT NULL/);
  assert.match(sql, /p256dh_ciphertext TEXT NOT NULL/);
  assert.match(sql, /auth_ciphertext TEXT NOT NULL/);
  assert.doesNotMatch(sql, /endpoint TEXT NOT NULL|p256dh TEXT NOT NULL|auth TEXT NOT NULL/i);
});

test("notification and outbox events are idempotent", () => {
  assert.match(sql, /event_key TEXT NOT NULL UNIQUE/);
  assert.match(sql, /trapa_notification_outbox/);
  assert.match(sql, /status IN \('queued','sending','sent','failed','cancelled'\)/);
});

test("notification records restrict categories, event types and dashboard targets", () => {
  assert.match(sql, /category IN \('financial','operational','approval'\)/);
  assert.match(sql, /event_type IN/);
  assert.match(sql, /CHECK \(dashboard_path LIKE '\/founder%'/);
});

test("migration is additive and contains no destructive table operations", () => {
  assert.doesNotMatch(sql, /DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM/i);
});

test("founder notification migration is transaction-wrapped", () => {
  assert.match(sql, /^--[\\s\\S]*?BEGIN;/);
  assert.match(sql, /COMMIT;\\s*$/);
});
