import test from "node:test";
import assert from "node:assert/strict";
import { applyRailwayClientIp, railwayClientIp } from "./railway-client-ip.js";

test("uses a valid Railway X-Real-IP address", () => {
  assert.equal(railwayClientIp({ "x-real-ip": "203.0.113.7" }), "203.0.113.7");
  assert.equal(railwayClientIp({ "x-real-ip": "2001:db8::7" }), "2001:db8::7");
});

test("does not trust X-Forwarded-For as a substitute", () => {
  assert.equal(railwayClientIp({ "x-forwarded-for": "203.0.113.7" }), null);
});

test("replaces a caller-supplied CF-Connecting-IP with the validated edge IP", () => {
  const headers = new Headers({ "CF-Connecting-IP": "198.51.100.99" });
  assert.equal(applyRailwayClientIp(headers, {
    "x-real-ip": "203.0.113.7",
    "x-forwarded-for": "198.51.100.99"
  }), "203.0.113.7");
  assert.equal(headers.get("CF-Connecting-IP"), "203.0.113.7");
});

test("removes caller-supplied CF-Connecting-IP when X-Real-IP is absent or invalid", () => {
  for (const incoming of [
    {},
    { "x-real-ip": "not-an-ip" },
    { "x-real-ip": "203.0.113.7, 198.51.100.8" },
    { "x-real-ip": ["203.0.113.7", "198.51.100.8"] }
  ]) {
    const headers = new Headers({ "CF-Connecting-IP": "198.51.100.99" });
    assert.equal(applyRailwayClientIp(headers, incoming), null);
    assert.equal(headers.has("CF-Connecting-IP"), false);
  }
});
