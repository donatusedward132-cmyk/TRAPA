import test from "node:test";
import assert from "node:assert/strict";
import { sendSignInEmail } from "./email-delivery.js";

test("sends a one-time sign-in link through Resend without exposing the token", async () => {
  let captured;
  const result = await sendSignInEmail({
    apiKey: "re_test_secret",
    from: "TRAPA <login@example.com>",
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
