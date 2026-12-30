import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("homepage presents TRAPA as a worldwide business discovery marketplace", () => {
  assert.match(html, /A global business discovery marketplace/);
  assert.match(html, /Find what you need/);
  assert.match(html, /Discover who sells it/);
  assert.match(html, /Search TRAPA/);
  assert.match(html, /Businesses and products/);
});

test("marketplace search supports product queries and optional location filters", () => {
  assert.match(html, /id="query"/);
  assert.match(html, /id="city"/);
  assert.match(html, /id="country"/);
  assert.match(html, /api\/marketplace\/search/);
  assert.match(html, /published listings only/i);
});

test("business cards offer only safe direct contact links", () => {
  assert.match(html, /function safeUrl\(value\)/);
  assert.match(html, /function addLink\(container,label,value\)/);
  assert.match(html, /Website/);
  assert.match(html, /WhatsApp/);
  assert.match(html, /noopener noreferrer/);
});

test("seller onboarding and monetisation are not falsely advertised as active", () => {
  assert.match(html, /Seller onboarding is not open yet/);
  assert.match(html, /Paid promotions and subscriptions will be introduced only with clear prices and terms/);
});

test("homepage no longer presents the retired problem-solving product as TRAPA's main offer", () => {
  assert.doesNotMatch(html, /IMAGINE IT\. DESIGN IT\. BUILD IT\./);
  assert.doesNotMatch(html, /Solve real-world problems with AI/);
});
