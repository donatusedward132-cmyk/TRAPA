import test from "node:test";
import assert from "node:assert/strict";
import { isPayFastSourceIp, PAYFAST_SOURCE_RANGES } from "./payfast-source-ip.mjs";

test("keeps the documented PayFast source ranges explicit", () => {
  assert.deepEqual(PAYFAST_SOURCE_RANGES, [
    "197.97.145.144/28",
    "41.74.179.192/27",
    "102.216.36.0/28",
    "102.216.36.128/28",
    "144.126.193.139/32"
  ]);
});

test("accepts addresses at the start and end of each documented range", () => {
  for (const ip of [
    "197.97.145.144", "197.97.145.159",
    "41.74.179.192", "41.74.179.223",
    "102.216.36.0", "102.216.36.15",
    "102.216.36.128", "102.216.36.143",
    "144.126.193.139"
  ]) assert.equal(isPayFastSourceIp(ip), true, ip);
});

test("rejects adjacent and unrelated addresses", () => {
  for (const ip of [
    "197.97.145.143", "197.97.145.160",
    "41.74.179.191", "41.74.179.224",
    "102.216.36.16", "102.216.36.127",
    "102.216.36.144", "144.126.193.138",
    "8.8.8.8"
  ]) assert.equal(isPayFastSourceIp(ip), false, ip);
});

test("fails closed for IPv6, malformed and missing source addresses", () => {
  for (const ip of [null, undefined, "", "not-an-ip", "2001:db8::1", "127.0.0.1, 8.8.8.8"]) {
    assert.equal(isPayFastSourceIp(ip), false);
  }
});
