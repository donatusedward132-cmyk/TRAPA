import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../worker/index.js", import.meta.url), "utf8");

test("founder notification feed is protected by founder authentication", () => {
  for (const route of [
    'url.pathname === "/api/founder/notifications"',
    'url.pathname === "/api/founder/notifications/read"',
    'url.pathname === "/api/founder/notifications/test"'
  ]) {
    const at = source.indexOf(route);
    assert.notEqual(at, -1, "missing route: " + route);
    const block = source.slice(at, at + 700);
    assert.match(block, /session\(\)/);
    assert.match(block, /Founder sign-in required/);
  }
});

test("notification write routes require same-origin requests", () => {
  const readAt = source.indexOf('url.pathname === "/api/founder/notifications/read"');
  const testAt = source.indexOf('url.pathname === "/api/founder/notifications/test"');
  assert.match(source.slice(readAt, readAt + 700), /origin !== url\.origin/);
  assert.match(source.slice(testAt, testAt + 700), /origin !== url\.origin/);
});

test("notification read IDs are bounded numeric identifiers", () => {
  assert.match(source, /\/\^\\d\{1,18\}\$\//);
});

test("test alerts are queued with a unique event key and no financial claim", () => {
  const at = source.indexOf('url.pathname === "/api/founder/notifications/test"');
  const block = source.slice(at, at + 2600);
  assert.match(block, /crypto\.randomUUID\(\)/);
  assert.match(block, /trapa_founder_notifications/);
  assert.match(block, /trapa_notification_outbox/);
  assert.match(block, /'operational', 'test'/);
});

test("notification feed returns only the signed-in founder's records", () => {
  const at = source.indexOf('url.pathname === "/api/founder/notifications"');
  const block = source.slice(at, at + 1800);
  assert.match(block, /WHERE founder_login = \$1/);
  assert.match(block, /LIMIT 30/);
});

test("private dashboard inline code receives a per-response CSP nonce", () => {
  const at = source.indexOf("const htmlResponse =");
  const block = source.slice(at, at + 1000);
  assert.match(block, /crypto\.getRandomValues/);
  assert.match(block, /script-src 'nonce-/);
  assert.match(block, /html\.replace\(\/<script>/);
});

test("Railway API origin is explicitly allowlisted for same-origin dashboard requests", () => {
  assert.match(source, /"https:\/\/trapa-api-production\.up\.railway\.app"/);
});

test("founder dashboard exposes a private notification feed and explicit test action", () => {
  assert.match(source, /id='notification-panel'/);
  assert.match(source, /id='notification-list'/);
  assert.match(source, /id='notification-test'/);
  assert.match(source, /await loadNotifications\(\)/);
  assert.match(source, /createElement\('article'\)/);
  assert.match(source, /createElement\('button'\)/);
});
