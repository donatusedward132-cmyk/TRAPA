import test from "node:test";
import assert from "node:assert/strict";
import { applyRailwayClientIp } from "./railway-client-ip.mjs";

function apply(incomingHeaders, existing = { "CF-Connecting-IP": "198.51.100.99" }) {
  const headers = new Headers(existing);
  const result = applyRailwayClientIp(headers, incomingHeaders);
  return { result, headers };
}

test("uses a valid Railway X-Real-IP IPv4 address", () => {
  const { result, headers } = apply({ "x-real-ip": "203.0.113.10" });
  assert.equal(result, "203.0.113.10");
  assert.equal(headers.get("CF-Connecting-IP"), "203.0.113.10");
});

test("uses a valid Railway X-Real-IP IPv6 address", () => {
  const { result, headers } = apply({ "x-real-ip": "2001:db8::1" });
  assert.equal(result, "2001:db8::1");
  assert.equal(headers.get("CF-Connecting-IP"), "2001:db8::1");
});

test("ignores attacker-supplied X-Forwarded-For when X-Real-IP is trusted", () => {
  const { result, headers } = apply({
    "x-real-ip": "203.0.113.11",
    "x-forwarded-for": "127.0.0.1, 10.0.0.2"
  });
  assert.equal(result, "203.0.113.11");
  assert.equal(headers.get("CF-Connecting-IP"), "203.0.113.11");
});

test("does not fall back to X-Forwarded-For when X-Real-IP is missing", () => {
  const { result, headers } = apply({ "x-forwarded-for": "203.0.113.12" });
  assert.equal(result, null);
  assert.equal(headers.has("CF-Connecting-IP"), false);
});

test("removes caller-supplied CF-Connecting-IP when X-Real-IP is missing", () => {
  const { result, headers } = apply({ "cf-connecting-ip": "192.0.2.123" });
  assert.equal(result, null);
  assert.equal(headers.has("CF-Connecting-IP"), false);
});

test("rejects malformed and comma-separated X-Real-IP values", () => {
  for (const value of ["not-an-ip", "203.0.113.1, 127.0.0.1", "", "  "]) {
    const { result, headers } = apply({ "x-real-ip": value });
    assert.equal(result, null, value);
    assert.equal(headers.has("CF-Connecting-IP"), false, value);
  }
});

test("rejects duplicate X-Real-IP header values", () => {
  const { result, headers } = apply({ "x-real-ip": ["203.0.113.1", "203.0.113.2"] });
  assert.equal(result, null);
  assert.equal(headers.has("CF-Connecting-IP"), false);
});
