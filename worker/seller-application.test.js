import test from "node:test";
import assert from "node:assert/strict";
import { validateSellerApplication, createSellerApplication } from "./seller-application.js";

const valid = {
  businessName: "Abuja Bags",
  email: "OWNER@EXAMPLE.COM",
  countryCode: "ng",
  city: "Abuja",
  category: "Fashion accessories",
  websiteUrl: "https://example.com/shop",
  description: "We sell handmade bags and travel accessories.",
  consent: true
};

test("validates and normalizes a seller application", () => {
  assert.deepEqual(validateSellerApplication(valid), {
    businessName: "Abuja Bags",
    email: "owner@example.com",
    countryCode: "NG",
    city: "Abuja",
    category: "Fashion accessories",
    websiteUrl: "https://example.com/shop",
    description: "We sell handmade bags and travel accessories."
  });
});

test("rejects missing consent, invalid email, country, and short descriptions", () => {
  assert.throws(() => validateSellerApplication({ ...valid, consent: false }), /Consent/);
  assert.throws(() => validateSellerApplication({ ...valid, email: "bad" }), /email/);
  assert.throws(() => validateSellerApplication({ ...valid, countryCode: "NGA" }), /country/);
  assert.throws(() => validateSellerApplication({ ...valid, description: "Short" }), /20 characters/);
});

test("rejects unsafe website protocols and malformed payloads", () => {
  assert.throws(() => validateSellerApplication({ ...valid, websiteUrl: "javascript:alert(1)" }), /Website/);
  assert.throws(() => validateSellerApplication(null), /valid business details/);
});

test("persists only validated application fields with parameterized SQL", async () => {
  let captured;
  const saved = await createSellerApplication({ query: async (sql, values) => {
    captured = { sql, values };
    return { rows: [{ id: "42", application_status: "pending_review", created_at: "2027-01-01T00:00:00Z" }] };
  } }, validateSellerApplication(valid));
  assert.equal(saved.application_status, "pending_review");
  assert.match(captured.sql, /INSERT INTO trapa_seller_applications/);
  assert.doesNotMatch(captured.sql, /OWNER@EXAMPLE.COM|Abuja Bags/);
  assert.deepEqual(captured.values, ["Abuja Bags", "owner@example.com", "NG", "Abuja", "Fashion accessories", "https://example.com/shop", "We sell handmade bags and travel accessories."]);
});

test("fails closed without a database pool", async () => {
  await assert.rejects(() => createSellerApplication(null, validateSellerApplication(valid)), /storage is unavailable/);
});
