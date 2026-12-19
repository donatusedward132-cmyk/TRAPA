import test from "node:test";
import assert from "node:assert/strict";
import { sendSignInEmail, sendDigitalProductDeliveryEmail } from "./email-delivery.js";

test("sends a one-time sign-in link through Resend without exposing the token", async () => {
  let captured;
  const result = await sendSignInEmail({
    apiKey: "re_test_secret", from: "TRAPA <login@example.com>",
    to: "Person@Example.com",
    signInUrl: "https://trapa-production.up.railway.app/api/account/verify?token=opaque-token",
    fetchImpl: async (url, options) => {
      captured = { url, options, body: JSON.parse(options.body) };
      return { ok: true };
    }
  });
  assert.deepEqual(result, { sent: true });
  assert.equal(captured.url, "https://api.resend.com/emails");
  assert.equal(captured.options.headers.Authorization, "Bearer re_test_secret");
  assert.deepEqual(captured.body.to, ["person@example.com"]);
  assert.match(captured.body.text, /opaque-token/);
  assert.match(captured.body.text, /only be used once/);
});

test("sends a private, expiring digital-product download link", async () => {
  let captured;
  const result = await sendDigitalProductDeliveryEmail({
    apiKey: "re_test_secret", from: "TRAPA <sales@example.com>",
    to: "Buyer@Example.com",
    downloadUrl: "https://trapa-production.up.railway.app/api/digital-products/business-starter-kit/download?token=opaque-token",
    fetchImpl: async (url, options) => {
      captured = { url, body: JSON.parse(options.body) };
      return { ok: true };
    }
  });
  assert.deepEqual(result, { sent: true });
  assert.equal(captured.url, "https://api.resend.com/emails");
  assert.deepEqual(captured.body.to, ["buyer@example.com"]);
  assert.match(captured.body.subject, /Business Starter Kit/);
  assert.match(captured.body.text, /opaque-token/);
  assert.match(captured.body.text, /expires in 30 minutes/);
  assert.doesNotMatch(captured.body.text, /\.zip/);
});

test("rejects a non-TRAPA or non-HTTPS product download URL", async () => {
  const base = {
    apiKey: "re_test_secret", from: "TRAPA <sales@example.com>", to: "a@example.com",
    downloadUrl: "https://example.com/private.zip"
  };
  await assert.rejects(() => sendDigitalProductDeliveryEmail(base), /secure TRAPA download endpoint/);
  await assert.rejects(() => sendDigitalProductDeliveryEmail({
    ...base, downloadUrl: "http://trapa-production.up.railway.app/api/digital-products/business-starter-kit/download?token=x"
  }), /secure TRAPA download endpoint/);
});

test("fails closed when email configuration is missing", async () => {
  await assert.rejects(() => sendSignInEmail({
    apiKey: "", from: "TRAPA <login@example.com>", to: "a@example.com",
    signInUrl: "https://example.com/verify"
  }), /not configured/);
});

test("rejects invalid recipients and insecure sign-in links", async () => {
  const base = {
    apiKey: "re_test_secret", from: "TRAPA <login@example.com>",
    to: "a@example.com", signInUrl: "https://example.com/verify"
  };
  await assert.rejects(() => sendSignInEmail({ ...base, to: "not-an-email" }), /Invalid recipient/);
  await assert.rejects(() => sendSignInEmail({ ...base, signInUrl: "http://example.com/verify" }), /HTTPS/);
});

test("does not leak provider response details on delivery failure", async () => {
  await assert.rejects(() => sendSignInEmail({
    apiKey: "re_test_secret", from: "TRAPA <login@example.com>",
    to: "a@example.com", signInUrl: "https://example.com/verify",
    fetchImpl: async () => ({ ok: false, text: async () => "private provider detail" })
  }), error => {
    assert.equal(error.message, "Sign-in email could not be delivered");
    assert.doesNotMatch(error.message, /private provider detail/);
    return true;
  });
});
