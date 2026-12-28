import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

const html = readFileSync(new URL("../marketplace.html", import.meta.url), "utf8");
const scriptStart = html.indexOf("<script>");
const scriptEnd = html.indexOf("</script>", scriptStart);
if (scriptStart < 0 || scriptEnd < 0) throw new Error("Could not find the TRAPA marketplace script");
const script = html.slice(scriptStart + 8, scriptEnd);

const validatorStart = script.indexOf("function safeUrl(value){");
const validatorEnd = script.indexOf("\nfunction addText", validatorStart);
if (validatorStart < 0 || validatorEnd < 0) throw new Error("Could not find marketplace outbound-link validator");
const safeUrlSource = script.slice(validatorStart, validatorEnd);
const safeUrl = runInNewContext("(" + safeUrlSource + ")", { URL });

test("allows secure HTTP and HTTPS business links", () => {
  assert.equal(safeUrl("https://example.com/shop"), "https://example.com/shop");
  assert.equal(safeUrl("http://example.com"), "http://example.com/");
});

test("rejects executable and unsupported business link schemes", () => {
  assert.equal(safeUrl("javascript:alert(1)"), null);
  assert.equal(safeUrl("data:text/html,unsafe"), null);
  assert.equal(safeUrl("not a URL"), null);
  assert.equal(safeUrl(""), null);
});

test("marketplace searches use the public business search API", () => {
  assert.ok(script.includes("/api/marketplace/search"));
  assert.ok(script.includes("URLSearchParams"));
  assert.ok(script.includes("params.set('limit','20')"));
  assert.ok(script.includes("if(!response.ok)throw new Error"));
});

test("marketplace displays API-returned business details without injecting HTML", () => {
  for (const field of ["business.name", "business.description", "business.website_url", "business.contact_url"]) {
    assert.ok(script.includes(field), "missing " + field);
  }
  assert.ok(script.includes("textContent"));
  assert.ok(!script.includes("innerHTML"));
});

test("seller registration stays disabled until the secure seller flow is ready", () => {
  assert.ok(html.includes("Seller registration: in development"));
  assert.ok(html.includes("We will not collect business details until the secure seller process is ready"));
});

test("marketplace cards display published products and services safely", () => {
  assert.ok(script.includes("Array.isArray(business.products)"));
  assert.ok(script.includes("products.slice(0,6)"));
  assert.ok(script.includes("product.price_amount"));
  assert.ok(script.includes("safeUrl(product.product_url)"));
  assert.ok(script.includes("textContent"));
  assert.ok(!script.includes("innerHTML"));
});

test("worldwide country filter accepts any two-letter country code", () => {
  assert.ok(html.includes('id="country" maxlength="2"'));
  assert.ok(html.includes('pattern="[A-Za-z]{2}"'));
  assert.ok(script.includes("country.value.trim().toUpperCase()"));
  assert.ok(!html.includes('<option value="ZA">'));
});
