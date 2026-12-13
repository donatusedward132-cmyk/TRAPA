import test from "node:test";
import assert from "node:assert/strict";
import { createSignInEmailDelivery } from "./sign-in-email.js";

const token = "A".repeat(43);
const validOptions = {
  from: "TRAPA <sign-in@example.com>",
  allowedOrigins: ["https://trapa.example"],
  buildSignInUrl: ({ token: value }) => `https://trapa.example/verify?token=${encodeURIComponent(value)}`
};

test("sends a short-lived one-time sign-in link through an injected transport", async () => {
  let message;
  const deliver = createSignInEmailDelivery({
    ...validOptions,
    sendEmail: async value => { message = value; }
  });
  const result = await deliver({
    email: " Person@Example.COM ",
    token,
    expiresInSeconds: 900
  });

  assert.deepEqual(result, { sent: true });
  assert.equal(message.to, "person@example.com");
  assert.equal(message.from, validOptions.from);
  assert.match(message.text, /https:\/\/trapa\.example\/verify\?token=/);
  assert.match(message.html, /Sign in to TRAPA/);
  assert.match(message.text, /used once/);
  assert.match(message.text, /15 minute/);
  assert.ok(!("token" in result));
});

test("rejects invalid recipient, token, and lifetime before sending", async () => {
  let sends = 0;
  const deliver = createSignInEmailDelivery({
    ...validOptions,
    sendEmail: async () => { sends++; }
  });
  await assert.rejects(() => deliver({ email: "bad", token, expiresInSeconds: 900 }), /recipient/);
  await assert.rejects(() => deliver({ email: "person@example.com", token: "bad", expiresInSeconds: 900 }), /challenge/);
  await assert.rejects(() => deliver({ email: "person@example.com", token, expiresInSeconds: 30 }), /lifetime/);
  assert.equal(sends, 0);
});

test("rejects non-HTTPS sign-in links and never calls the transport", async () => {
  let sends = 0;
  const deliver = createSignInEmailDelivery({
    ...validOptions,
    buildSignInUrl: () => `http://trapa.example/verify?token=${token}`,
    sendEmail: async () => { sends++; }
  });
  await assert.rejects(() => deliver({
    email: "person@example.com",
    token,
    expiresInSeconds: 900
  }), /could not be prepared/);
  assert.equal(sends, 0);
});

test("rejects HTTPS links on unapproved origins and never calls the transport", async () => {
  let sends = 0;
  const deliver = createSignInEmailDelivery({
    ...validOptions,
    buildSignInUrl: () => `https://attacker.example/verify?token=${token}`,
    sendEmail: async () => { sends++; }
  });
  await assert.rejects(() => deliver({ email: "person@example.com", token, expiresInSeconds: 900 }), /could not be prepared/);
  assert.equal(sends, 0);
});

test("requires exact HTTPS origins at construction", () => {
  assert.throws(() => createSignInEmailDelivery({ ...validOptions, allowedOrigins: ["https://trapa.example/path"], sendEmail: async () => {} }), /exact HTTPS origins/);
  assert.throws(() => createSignInEmailDelivery({ ...validOptions, allowedOrigins: [], sendEmail: async () => {} }), /origins are required/);
});

test("does not expose provider error details", async () => {
  const deliver = createSignInEmailDelivery({
    ...validOptions,
    sendEmail: async () => { throw new Error(`provider failure containing ${token}`); }
  });
  await assert.rejects(() => deliver({
    email: "person@example.com",
    token,
    expiresInSeconds: 900
  }), error => {
    assert.equal(error.message, "Sign-in email delivery failed");
    assert.ok(!error.message.includes(token));
    return true;
  });
});

test("requires an injected transport and URL builder", () => {
  assert.throws(() => createSignInEmailDelivery({ from: "TRAPA <a@example.com>" }), /transport/);
  assert.throws(() => createSignInEmailDelivery({
    sendEmail: async () => {},
    from: "TRAPA <a@example.com>"
  }), /URL builder/);
});

test("rejects newline injection in sender and subject headers", () => {
  assert.throws(() => createSignInEmailDelivery({
    ...validOptions,
    from: "TRAPA <sign-in@example.com>\r\nBcc: attacker@example.com",
    sendEmail: async () => {}
  }), /sender address/);
  assert.throws(() => createSignInEmailDelivery({
    ...validOptions,
    subject: "TRAPA sign-in\r\nBcc: attacker@example.com",
    sendEmail: async () => {}
  }), /email subject/);
});

test("rejects credential-bearing and fragment-bearing sign-in URLs", async () => {
  for (const unsafeUrl of [
    `https://user:password@trapa.example/verify?token=${token}`,
    `https://trapa.example/verify?token=${token}#token-fragment`
  ]) {
    let sends = 0;
    const deliver = createSignInEmailDelivery({
      ...validOptions,
      buildSignInUrl: () => unsafeUrl,
      sendEmail: async () => { sends++; }
    });
    await assert.rejects(() => deliver({
      email: "person@example.com",
      token,
      expiresInSeconds: 900
    }), /could not be prepared/);
    assert.equal(sends, 0);
  }
});

test("does not accept an approved-origin lookalike subdomain", async () => {
  let sends = 0;
  const deliver = createSignInEmailDelivery({
    ...validOptions,
    buildSignInUrl: () => `https://trapa.example.attacker.test/verify?token=${token}`,
    sendEmail: async () => { sends++; }
  });
  await assert.rejects(() => deliver({
    email: "person@example.com",
    token,
    expiresInSeconds: 900
  }), /could not be prepared/);
  assert.equal(sends, 0);
});
