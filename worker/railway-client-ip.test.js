import test from "node:test";
import assert from "node:assert/strict";
import { railwayClientIp } from "./railway-client-ip.js";

test("uses a valid Railway X-Real-IP address", () => {
  assert.equal(railwayClientIp({ "x-real-ip": "203.0.113.7" }), "203.0.113.7");
  assert.equal(railwayClientIp({ "x-real-ip": "2001:db8::7" }), "2001:db8::7");
});

test("does not trust X-Forwarded-For as a substitute", () => {
  assert.equal(railwayClientIp({ "x-forwarded-for": "203.0.113.7" }), null);
});

test("rejects missing, malformed, multi-value and duplicate header representations", () => {
  assert.equal(railwayClientIp({}), null);
  assert.equal(railwayClientIp({ "x-real-ip": "not-an-ip" }), null);
  assert.equal(railwayClientIp({ "x-real-ip": "203.0.113.7, 198.51.100.8" }), null);
  assert.equal(railwayClientIp({ "x-real-ip": ["203.0.113.7", "198.51.100.8"] }), null);
  assert.equal(railwayClientIp({ "x-real-ip": " " }), null);
});
