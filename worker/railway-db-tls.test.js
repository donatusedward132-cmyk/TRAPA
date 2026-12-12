import test from "node:test";
import assert from "node:assert/strict";
import { railwayDatabaseTls } from "./railway-db-tls.js";

const certificate = [
  "-----BEGIN CERTIFICATE-----",
  "MIIBTESTONLY",
  "-----END CERTIFICATE-----"
].join("\n");

test("enables strict TLS verification when the Railway CA certificate is configured", () => {
  const result = railwayDatabaseTls(certificate);
  assert.equal(result.configured, true);
  assert.equal(result.ssl.rejectUnauthorized, true);
  assert.equal(result.ssl.ca, certificate);
});

test("keeps legacy TLS mode explicit when the CA certificate is absent or malformed", () => {
  for (const value of [undefined, "", "not a certificate", "-----BEGIN CERTIFICATE-----broken"]) {
    const result = railwayDatabaseTls(value);
    assert.equal(result.configured, false);
    assert.equal(result.ssl.rejectUnauthorized, false);
    assert.equal("ca" in result.ssl, false);
  }
});
